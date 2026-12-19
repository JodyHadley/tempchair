import "server-only";

import { Resend } from "resend";
import { prisma } from "@/lib/db/prisma";
import {
  SUPPRESSION_REASON_ALL,
  applyPreferenceSave,
  applyResubscribe,
  applyUnsubscribe,
  canonicalizeToken,
  chunkItems,
  marketingFromAddress,
  maskEmail,
  normalizeEmail,
  physicalMailingAddress,
  publicSiteUrl,
  PREVIEW_UNSUBSCRIBE_TOKEN,
  RESEND_BATCH_LIMIT,
  type AdminAudienceFilters,
  type AdminEmailDraft,
  type EmailPrefState,
  type EmailScope,
} from "@/lib/email/core";
import {
  filterAdminAudience,
  filterJobAlertRecipients,
  jobAlertsAreTestTraffic,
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

type Outbound = BuiltEmail & { to: string };

async function sendBatch(messages: Outbound[]): Promise<{ sent: number; failed: number; unconfigured: boolean }> {
  if (messages.length === 0) return { sent: 0, failed: 0, unconfigured: false };
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    console.error("RESEND_API_KEY is not set; skipped email send of", messages.length, "message(s).");
    return { sent: 0, failed: messages.length, unconfigured: true };
  }
  const resend = new Resend(key);
  const from = marketingFromAddress();
  let sent = 0;
  let failed = 0;
  for (const part of chunkItems(messages, RESEND_BATCH_LIMIT)) {
    try {
      const result = await resend.batch.send(
        part.map((message) => ({
          from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
          headers: message.headers,
        })),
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

export async function countAudience(filters: AdminAudienceFilters): Promise<number> {
  const workers = await loadWorkers();
  const suppressed = await suppressedEmailSet(workers.map((worker) => worker.email));
  return filterAdminAudience(workers, filters, suppressed).length;
}

export async function sendAdminCampaign(draft: AdminEmailDraft): Promise<{ sent: number; failed: number; unconfigured: boolean }> {
  const workers = await loadWorkers();
  const suppressed = await suppressedEmailSet(workers.map((worker) => worker.email));
  const recipients = filterAdminAudience(workers, draft, suppressed);
  const siteUrl = publicSiteUrl();
  const physicalAddress = physicalMailingAddress();
  const scope: EmailScope = draft.audience;
  const messages = recipients.map((worker) => {
    const built = buildPromotionalEmail({
      siteUrl,
      physicalAddress,
      token: worker.unsubscribeToken,
      scope,
      firstName: worker.firstName,
      subject: draft.subject,
      message: draft.message,
      kind: draft.kind,
    });
    return { to: worker.email, ...built };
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
  if (!worker) return null;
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
  };
}

async function writePreferenceChange(
  workerId: string,
  email: string,
  next: { state: EmailPrefState; suppression: "upsert" | "delete" | "none" },
): Promise<void> {
  const normalized = normalizeEmail(email);
  await prisma.$transaction(async (tx) => {
    await tx.workerProfile.update({
      where: { id: workerId },
      data: next.state,
    });
    if (next.suppression === "upsert") {
      await tx.emailSuppression.upsert({
        where: { email: normalized },
        create: { email: normalized, reason: SUPPRESSION_REASON_ALL },
        update: { reason: SUPPRESSION_REASON_ALL },
      });
    } else if (next.suppression === "delete") {
      await tx.emailSuppression.deleteMany({ where: { email: normalized } });
    }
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
    if (!worker) return { ok: false, error: "invalid" };
    const now = new Date();
    const next =
      mode === "unsubscribe"
        ? applyUnsubscribe(toState(worker), scope, now)
        : applyResubscribe(toState(worker), scope, now);
    await writePreferenceChange(worker.id, worker.email, next);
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

export async function workerEmailSuppressed(email: string): Promise<boolean> {
  const row = await prisma.emailSuppression.findUnique({
    where: { email: normalizeEmail(email) },
    select: { email: true },
  });
  return Boolean(row);
}
