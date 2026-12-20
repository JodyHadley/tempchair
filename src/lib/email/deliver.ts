import "server-only";

import { Resend } from "resend";
import { prisma } from "@/lib/db/prisma";
import {
  SUPPRESSION_REASON_ALL,
  applyClinicPreferenceSave,
  applyClinicResubscribe,
  applyClinicUnsubscribe,
  applyPreferenceSave,
  applyResubscribe,
  applyUnsubscribe,
  canonicalizeToken,
  chunkItems,
  maskEmail,
  normalizeEmail,
  outboundMarketingEmail,
  physicalMailingAddress,
  publicSiteUrl,
  PREVIEW_UNSUBSCRIBE_TOKEN,
  RESEND_BATCH_LIMIT,
  type AdminAudienceFilters,
  type AdminEmailDraft,
  type ClinicEmailPrefState,
  type EmailPrefState,
  type EmailScope,
} from "@/lib/email/core";
import {
  clinicGreetingName,
  dedupeAdminRecipients,
  filterAdminAudience,
  filterAdminClinicAudience,
  filterJobAlertRecipients,
  jobAlertsAreTestTraffic,
  type MailClinic,
  type MailWorker,
} from "@/lib/email/match";
import { buildJobAlertEmail, buildPromotionalEmail, type BuiltEmail } from "@/lib/email/template";

const includeTestFlag = true;

const workerSelect = {
  id: true,
  email: true,
  firstName: true,
  specialty: true,
  location: true,
  isTest: includeTestFlag,
  jobAlertsOptIn: true,
  marketingOptIn: true,
  unsubscribedAt: true,
  unsubscribeToken: true,
} as const;

const clinicSelect = {
  id: true,
  email: true,
  name: true,
  contactName: true,
  location: true,
  claimed: true,
  isTest: includeTestFlag,
  marketingOptIn: true,
  unsubscribedAt: true,
  unsubscribeToken: true,
} as const;

function toState(worker: {
  jobAlertsOptIn: boolean;
  marketingOptIn: boolean;
  jobAlertsOptInAt: Date | null;
  marketingOptInAt: Date | null;
  unsubscribedAt: Date | null;
}): EmailPrefState {
  return {
    jobAlertsOptIn: worker.jobAlertsOptIn,
    marketingOptIn: worker.marketingOptIn,
    jobAlertsOptInAt: worker.jobAlertsOptInAt,
    marketingOptInAt: worker.marketingOptInAt,
    unsubscribedAt: worker.unsubscribedAt,
  };
}

function toClinicState(clinic: {
  marketingOptIn: boolean;
  marketingOptInAt: Date | null;
  unsubscribedAt: Date | null;
}): ClinicEmailPrefState {
  return {
    marketingOptIn: clinic.marketingOptIn,
    marketingOptInAt: clinic.marketingOptInAt,
    unsubscribedAt: clinic.unsubscribedAt,
  };
}

export async function suppressedEmailSet(emails: readonly string[]): Promise<Set<string>> {
  const normalized = [...new Set(emails.map((email) => normalizeEmail(email)).filter(Boolean))];
  if (normalized.length === 0) return new Set();
  const rows = await prisma.emailSuppression.findMany({
    where: { email: { in: normalized } },
    select: { email: true },
  });
  return new Set(rows.map((row) => normalizeEmail(row.email)));
}

async function loadWorkers(): Promise<MailWorker[]> {
  const rows = await prisma.workerProfile.findMany({ select: workerSelect });
  return rows.map((row) => ({
    ...row,
    specialty: row.specialty,
  }));
}

async function loadClinics(): Promise<MailClinic[]> {
  const rows = await prisma.clinicProfile.findMany({ select: clinicSelect });
  return rows;
}

type Outbound = BuiltEmail & { to: string };

async function sendBatch(messages: Outbound[]): Promise<{ sent: number; failed: number; unconfigured: boolean }> {
  if (messages.length === 0) return { sent: 0, failed: 0, unconfigured: false };
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    console.error("RESEND_API_KEY is not set; skipped email send of", messages.length, "message(s).");
    return { sent: 0, failed: messages.length, unconfigured: true };
  }
  const resend = new Resend(key);
  let sent = 0;
  let failed = 0;
  for (const part of chunkItems(messages, RESEND_BATCH_LIMIT)) {
    try {
      const result = await resend.batch.send(
        part.map((message) => outboundMarketingEmail(message)),
      );
      if (result.error) {
        console.error("Resend batch error:", result.error.message ?? "unknown error");
        failed += part.length;
      } else {
        sent += part.length;
      }
    } catch (err) {
      console.error("Resend batch failed:", err instanceof Error ? err.message : err);
      failed += part.length;
    }
  }
  return { sent, failed, unconfigured: false };
}

export async function notifyMatchingWorkers(jobId: string): Promise<void> {
  try {
    const job = await prisma.jobPosting.findUnique({
      where: { id: jobId },
      include: { clinic: { select: { name: true, location: true, isTest: includeTestFlag } } },
    });
    if (!job) return;
    const isTest = jobAlertsAreTestTraffic(job.isTest, job.clinic.isTest);
    const workers = await prisma.workerProfile.findMany({
      where: { specialty: job.type },
      select: workerSelect,
    });
    const suppressed = await suppressedEmailSet(workers.map((worker) => worker.email));
    const recipients = filterJobAlertRecipients(
      workers,
      {
        type: job.type,
        isTest,
        status: job.status,
        expiresAt: job.expiresAt,
        endDate: job.endDate,
        clinicLocation: job.clinic.location,
      },
      suppressed,
    );
    const siteUrl = publicSiteUrl();
    const physicalAddress = physicalMailingAddress();
    const messages = recipients.map((worker) => {
      const built = buildJobAlertEmail({
        siteUrl,
        physicalAddress,
        token: worker.unsubscribeToken,
        firstName: worker.firstName,
        jobTitle: job.title,
        specialty: job.type,
        clinicName: job.clinic.name,
        clinicLocation: job.clinic.location,
        dates: job.dates,
        hours: job.hours,
        rate: job.rate,
        description: job.description,
      });
      return { to: worker.email, ...built };
    });
    const result = await sendBatch(messages);
    if (result.failed > 0) {
      console.error(`Job-match emails for ${jobId}: sent ${result.sent}, failed ${result.failed}.`);
    }
  } catch (err) {
    console.error("Job-match email notification failed:", err instanceof Error ? err.message : err);
  }
}

async function loadAdminRecipients(filters: AdminAudienceFilters): Promise<
  { email: string; token: string; firstName: string }[]
> {
  const [workers, clinics] = await Promise.all([loadWorkers(), loadClinics()]);
  const suppressed = await suppressedEmailSet([
    ...workers.map((worker) => worker.email),
    ...clinics.map((clinic) => clinic.email),
  ]);
  const workerRecipients = filterAdminAudience(workers, filters, suppressed).map((worker) => ({
    email: worker.email,
    token: worker.unsubscribeToken,
    firstName: worker.firstName,
  }));
  const clinicRecipients = filterAdminClinicAudience(clinics, filters, suppressed).flatMap((clinic) => {
    if (!clinic.unsubscribeToken) return [];
    return [{
      email: clinic.email,
      token: clinic.unsubscribeToken,
      firstName: clinicGreetingName(clinic),
    }];
  });
  return dedupeAdminRecipients([...workerRecipients, ...clinicRecipients]);
}

export async function countAudience(filters: AdminAudienceFilters): Promise<number> {
  const recipients = await loadAdminRecipients(filters);
  return recipients.length;
}

export async function sendAdminCampaign(draft: AdminEmailDraft): Promise<{ sent: number; failed: number; unconfigured: boolean }> {
  const recipients = await loadAdminRecipients(draft);
  const siteUrl = publicSiteUrl();
  const physicalAddress = physicalMailingAddress();
  const scope: EmailScope = draft.audience;
  const messages = recipients.map((recipient) => {
    const built = buildPromotionalEmail({
      siteUrl,
      physicalAddress,
      token: recipient.token,
      scope,
      firstName: recipient.firstName,
      subject: draft.subject,
      message: draft.message,
      kind: draft.kind,
    });
    return { to: recipient.email, ...built };
  });
  return sendBatch(messages);
}

export async function sendAdminTest(input: {
  to: string;
  firstName: string;
  draft: AdminEmailDraft;
}): Promise<{ sent: number; failed: number; unconfigured: boolean }> {
  const built = buildPromotionalEmail({
    siteUrl: publicSiteUrl(),
    physicalAddress: physicalMailingAddress(),
    token: PREVIEW_UNSUBSCRIBE_TOKEN,
    scope: input.draft.audience,
    firstName: input.firstName,
    subject: input.draft.subject,
    message: input.draft.message,
    kind: input.draft.kind,
    testBanner: true,
  });
  return sendBatch([{ to: input.to, ...built }]);
}

export type UnsubscribeView = {
  token: string;
  emailMask: string;
  jobAlertsOptIn: boolean;
  marketingOptIn: boolean;
  unsubscribedAt: Date | null;
  suppressed: boolean;
  recipientKind: "worker" | "clinic";
};

export async function loadUnsubscribeView(token: string): Promise<UnsubscribeView | null> {
  const worker = await prisma.workerProfile.findUnique({
    where: { unsubscribeToken: token },
    select: {
      email: true,
      unsubscribeToken: true,
      jobAlertsOptIn: true,
      marketingOptIn: true,
      unsubscribedAt: true,
    },
  });
  if (worker) {
    const suppressed = await prisma.emailSuppression.findUnique({
      where: { email: normalizeEmail(worker.email) },
      select: { email: true },
    });
    return {
      token: worker.unsubscribeToken,
      emailMask: maskEmail(worker.email),
      jobAlertsOptIn: worker.jobAlertsOptIn,
      marketingOptIn: worker.marketingOptIn,
      unsubscribedAt: worker.unsubscribedAt,
      suppressed: Boolean(suppressed),
      recipientKind: "worker",
    };
  }

  const clinic = await prisma.clinicProfile.findUnique({
    where: { unsubscribeToken: token },
    select: {
      email: true,
      unsubscribeToken: true,
      marketingOptIn: true,
      unsubscribedAt: true,
    },
  });
  if (!clinic?.unsubscribeToken) return null;
  const suppressed = await prisma.emailSuppression.findUnique({
    where: { email: normalizeEmail(clinic.email) },
    select: { email: true },
  });
  return {
    token: clinic.unsubscribeToken,
    emailMask: maskEmail(clinic.email),
    jobAlertsOptIn: false,
    marketingOptIn: clinic.marketingOptIn,
    unsubscribedAt: clinic.unsubscribedAt,
    suppressed: Boolean(suppressed),
    recipientKind: "clinic",
  };
}

async function writeSuppression(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  email: string,
  suppression: "upsert" | "delete" | "none",
): Promise<void> {
  const normalized = normalizeEmail(email);
  if (suppression === "upsert") {
    await tx.emailSuppression.upsert({
      where: { email: normalized },
      create: { email: normalized, reason: SUPPRESSION_REASON_ALL },
      update: { reason: SUPPRESSION_REASON_ALL },
    });
  } else if (suppression === "delete") {
    await tx.emailSuppression.deleteMany({ where: { email: normalized } });
  }
}

async function writePreferenceChange(
  workerId: string,
  email: string,
  next: { state: EmailPrefState; suppression: "upsert" | "delete" | "none" },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.workerProfile.update({
      where: { id: workerId },
      data: next.state,
    });
    await writeSuppression(tx, email, next.suppression);
  });
}

async function writeClinicPreferenceChange(
  clinicId: string,
  email: string,
  next: { state: ClinicEmailPrefState; suppression: "upsert" | "delete" | "none" },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.clinicProfile.update({
      where: { id: clinicId },
      data: next.state,
    });
    await writeSuppression(tx, email, next.suppression);
  });
}

export async function applyTokenChange(
  token: string,
  scope: EmailScope,
  mode: "unsubscribe" | "resubscribe",
): Promise<{ ok: true; preview: boolean } | { ok: false; error: "invalid" | "unavailable" }> {
  if (token === PREVIEW_UNSUBSCRIBE_TOKEN) return { ok: true, preview: true };
  const canonical = canonicalizeToken(token);
  if (!canonical) return { ok: false, error: "invalid" };
  try {
    const worker = await prisma.workerProfile.findUnique({
      where: { unsubscribeToken: canonical },
      select: {
        id: true,
        email: true,
        jobAlertsOptIn: true,
        marketingOptIn: true,
        jobAlertsOptInAt: true,
        marketingOptInAt: true,
        unsubscribedAt: true,
      },
    });
    const now = new Date();
    if (worker) {
      const next =
        mode === "unsubscribe"
          ? applyUnsubscribe(toState(worker), scope, now)
          : applyResubscribe(toState(worker), scope, now);
      await writePreferenceChange(worker.id, worker.email, next);
      return { ok: true, preview: false };
    }
    const clinic = await prisma.clinicProfile.findUnique({
      where: { unsubscribeToken: canonical },
      select: {
        id: true,
        email: true,
        marketingOptIn: true,
        marketingOptInAt: true,
        unsubscribedAt: true,
      },
    });
    if (!clinic) return { ok: false, error: "invalid" };
    const next =
      mode === "unsubscribe"
        ? applyClinicUnsubscribe(toClinicState(clinic), scope, now)
        : applyClinicResubscribe(toClinicState(clinic), scope, now);
    await writeClinicPreferenceChange(clinic.id, clinic.email, next);
    return { ok: true, preview: false };
  } catch (err) {
    console.error("Unsubscribe update failed:", err instanceof Error ? err.message : err);
    return { ok: false, error: "unavailable" };
  }
}

export async function saveWorkerPreferences(
  workerId: string,
  desired: { jobAlertsOptIn: boolean; marketingOptIn: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const worker = await prisma.workerProfile.findUnique({
      where: { id: workerId },
      select: {
        id: true,
        email: true,
        jobAlertsOptIn: true,
        marketingOptIn: true,
        jobAlertsOptInAt: true,
        marketingOptInAt: true,
        unsubscribedAt: true,
      },
    });
    if (!worker) return { ok: false, error: "Profile not found." };
    const next = applyPreferenceSave(toState(worker), desired, new Date());
    await writePreferenceChange(worker.id, worker.email, next);
    return { ok: true };
  } catch (err) {
    console.error("Email preference update failed:", err instanceof Error ? err.message : err);
    return { ok: false, error: "Could not save email preferences." };
  }
}

export async function saveClinicPreferences(
  clinicId: string,
  desired: { marketingOptIn: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const clinic = await prisma.clinicProfile.findUnique({
      where: { id: clinicId },
      select: {
        id: true,
        email: true,
        claimed: true,
        marketingOptIn: true,
        marketingOptInAt: true,
        unsubscribedAt: true,
      },
    });
    if (!clinic) return { ok: false, error: "Profile not found." };
    if (!clinic.claimed) return { ok: false, error: "Only claimed clinics can manage email preferences." };
    const next = applyClinicPreferenceSave(toClinicState(clinic), desired, new Date());
    await writeClinicPreferenceChange(clinic.id, clinic.email, next);
    return { ok: true };
  } catch (err) {
    console.error("Clinic email preference update failed:", err instanceof Error ? err.message : err);
    return { ok: false, error: "Could not save email preferences." };
  }
}

export async function workerEmailSuppressed(email: string): Promise<boolean> {
  const row = await prisma.emailSuppression.findUnique({
    where: { email: normalizeEmail(email) },
    select: { email: true },
  });
  return Boolean(row);
}
