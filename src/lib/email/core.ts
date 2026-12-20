import { randomBytes } from "node:crypto";
import { PREVIEW_UNSUBSCRIBE_TOKEN } from "@/lib/email/constants";

export { PREVIEW_UNSUBSCRIBE_TOKEN };
export const RESEND_BATCH_LIMIT = 100;
export const SUPPRESSION_REASON_ALL = "unsubscribe_all";

export const DEFAULT_MARKETING_FROM = "TempChair <noreply@notifications.tempchair.com>";
export const DEFAULT_PHYSICAL_ADDRESS = "TempChair · [Virtual Business Address Pending], Boise, ID";
export const DEFAULT_CONTACT_EMAIL = "hello@tempchair.com";
export const DEFAULT_REPLY_TO = "hello@tempchair.com";

export type EmailScope = "all" | "job_alerts" | "marketing";
export type EmailKind = "job_alerts" | "marketing";

const HEX_TOKEN = /^[0-9a-f]{64}$/i;
const UUID_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function generateUnsubscribeToken(): string {
  return randomBytes(32).toString("hex");
}

export function isUnsubscribeToken(token: string): boolean {
  return HEX_TOKEN.test(token) || UUID_TOKEN.test(token);
}

/** Lowercase hex or uuid token, or null when the value cannot be a stored token. */
export function canonicalizeToken(token: string | null | undefined): string | null {
  const trimmed = (token ?? "").trim();
  if (!isUnsubscribeToken(trimmed)) return null;
  return trimmed.toLowerCase();
}

export function maskEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const at = normalized.indexOf("@");
  if (at <= 0 || at === normalized.length - 1) return "your email";
  return `${normalized.slice(0, 1)}***@${normalized.slice(at + 1)}`;
}

export type EmailPrefState = {
  jobAlertsOptIn: boolean;
  marketingOptIn: boolean;
  jobAlertsOptInAt: Date | null;
  marketingOptInAt: Date | null;
  unsubscribedAt: Date | null;
};

export type SuppressionOp = "upsert" | "delete" | "none";

export function newWorkerEmailFields(input: {
  jobAlertsOptIn: boolean;
  marketingOptIn: boolean;
  now?: Date;
  token?: string;
}): EmailPrefState & { unsubscribeToken: string } {
  const now = input.now ?? new Date();
  return {
    jobAlertsOptIn: input.jobAlertsOptIn,
    marketingOptIn: input.marketingOptIn,
    jobAlertsOptInAt: input.jobAlertsOptIn ? now : null,
    marketingOptInAt: input.marketingOptIn ? now : null,
    unsubscribedAt: null,
    unsubscribeToken: input.token ?? generateUnsubscribeToken(),
  };
}

export type ClinicEmailPrefState = {
  marketingOptIn: boolean;
  marketingOptInAt: Date | null;
  unsubscribedAt: Date | null;
};

export function newClinicEmailFields(input: {
  marketingOptIn: boolean;
  now?: Date;
  token?: string;
}): ClinicEmailPrefState & { unsubscribeToken: string } {
  const now = input.now ?? new Date();
  return {
    marketingOptIn: input.marketingOptIn,
    marketingOptInAt: input.marketingOptIn ? now : null,
    unsubscribedAt: null,
    unsubscribeToken: input.token ?? generateUnsubscribeToken(),
  };
}

export function clinicPrefAsWorkerState(current: ClinicEmailPrefState): EmailPrefState {
  return {
    jobAlertsOptIn: false,
    marketingOptIn: current.marketingOptIn,
    jobAlertsOptInAt: null,
    marketingOptInAt: current.marketingOptInAt,
    unsubscribedAt: current.unsubscribedAt,
  };
}

export function workerStateAsClinicPref(state: EmailPrefState): ClinicEmailPrefState {
  return {
    marketingOptIn: state.marketingOptIn,
    marketingOptInAt: state.marketingOptInAt,
    unsubscribedAt: state.unsubscribedAt,
  };
}

export function applyClinicUnsubscribe(
  current: ClinicEmailPrefState,
  scope: EmailScope,
  now: Date,
): { state: ClinicEmailPrefState; suppression: SuppressionOp } {
  if (scope === "job_alerts") {
    return { state: current, suppression: "none" };
  }
  const next = applyUnsubscribe(clinicPrefAsWorkerState(current), scope === "marketing" ? "marketing" : "all", now);
  return { state: workerStateAsClinicPref(next.state), suppression: next.suppression };
}

export function applyClinicResubscribe(
  current: ClinicEmailPrefState,
  scope: EmailScope,
  now: Date,
): { state: ClinicEmailPrefState; suppression: SuppressionOp } {
  if (scope === "job_alerts") {
    return { state: current, suppression: "none" };
  }
  const next = applyResubscribe(clinicPrefAsWorkerState(current), scope === "marketing" ? "marketing" : "all", now);
  return { state: workerStateAsClinicPref(next.state), suppression: next.suppression };
}

export function applyClinicPreferenceSave(
  current: ClinicEmailPrefState,
  desired: { marketingOptIn: boolean },
  now: Date,
): { state: ClinicEmailPrefState; suppression: SuppressionOp } {
  const next = applyPreferenceSave(
    clinicPrefAsWorkerState(current),
    { jobAlertsOptIn: false, marketingOptIn: desired.marketingOptIn },
    now,
  );
  return { state: workerStateAsClinicPref(next.state), suppression: next.suppression };
}

export function canSendClinicEmail(input: {
  marketingOptIn: boolean;
  unsubscribedAt: Date | null;
  suppressed: boolean;
}): boolean {
  return canSendEmail({
    kind: "marketing",
    jobAlertsOptIn: false,
    marketingOptIn: input.marketingOptIn,
    unsubscribedAt: input.unsubscribedAt,
    suppressed: input.suppressed,
  });
}

export function applyUnsubscribe(
  current: EmailPrefState,
  scope: EmailScope,
  now: Date,
): { state: EmailPrefState; suppression: SuppressionOp } {
  if (scope === "job_alerts") {
    return {
      state: { ...current, jobAlertsOptIn: false, jobAlertsOptInAt: null },
      suppression: "none",
    };
  }
  if (scope === "marketing") {
    return {
      state: { ...current, marketingOptIn: false, marketingOptInAt: null },
      suppression: "none",
    };
  }
  return {
    state: {
      jobAlertsOptIn: false,
      marketingOptIn: false,
      jobAlertsOptInAt: null,
      marketingOptInAt: null,
      unsubscribedAt: now,
    },
    suppression: "upsert",
  };
}

export function applyResubscribe(
  current: EmailPrefState,
  scope: EmailScope,
  now: Date,
): { state: EmailPrefState; suppression: SuppressionOp } {
  const state: EmailPrefState = { ...current, unsubscribedAt: null };
  if (scope === "all" || scope === "job_alerts") {
    state.jobAlertsOptIn = true;
    state.jobAlertsOptInAt = current.jobAlertsOptIn ? current.jobAlertsOptInAt : now;
  }
  if (scope === "all" || scope === "marketing") {
    state.marketingOptIn = true;
    state.marketingOptInAt = current.marketingOptIn ? current.marketingOptInAt : now;
  }
  return { state, suppression: "delete" };
}

/**
 * Dashboard save. Turning either list back on clears a full-unsubscribe suppression.
 * Turning both off records a full unsubscribe so it survives account deletion.
 */
export function applyPreferenceSave(
  current: EmailPrefState,
  desired: { jobAlertsOptIn: boolean; marketingOptIn: boolean },
  now: Date,
): { state: EmailPrefState; suppression: SuppressionOp } {
  const anyOn = desired.jobAlertsOptIn || desired.marketingOptIn;
  return {
    state: {
      jobAlertsOptIn: desired.jobAlertsOptIn,
      marketingOptIn: desired.marketingOptIn,
      jobAlertsOptInAt: desired.jobAlertsOptIn
        ? current.jobAlertsOptIn
          ? current.jobAlertsOptInAt
          : now
        : null,
      marketingOptInAt: desired.marketingOptIn
        ? current.marketingOptIn
          ? current.marketingOptInAt
          : now
        : null,
      unsubscribedAt: anyOn ? null : (current.unsubscribedAt ?? now),
    },
    suppression: anyOn ? "delete" : "upsert",
  };
}

export function findWorkerByUnsubscribeToken<T extends { unsubscribeToken: string }>(
  workers: readonly T[],
  token: string,
): T | null {
  return findByUnsubscribeToken(workers, token);
}

export function findByUnsubscribeToken<T extends { unsubscribeToken: string | null }>(
  rows: readonly T[],
  token: string,
): T | null {
  const canonical = canonicalizeToken(token);
  if (!canonical) return null;
  return rows.find((row) => (row.unsubscribeToken ?? "").toLowerCase() === canonical) ?? null;
}

/** Central gate for job-match and promotional mail. Suppression wins over opt-in flags. */
export function canSendEmail(input: {
  kind: EmailKind;
  jobAlertsOptIn: boolean;
  marketingOptIn: boolean;
  unsubscribedAt: Date | null;
  suppressed: boolean;
}): boolean {
  if (input.suppressed) return false;
  if (input.unsubscribedAt) return false;
  if (input.kind === "job_alerts") return input.jobAlertsOptIn;
  return input.marketingOptIn;
}

export function marketingFromAddress(): string {
  const configured = process.env.EMAIL_MARKETING_FROM?.trim();
  return configured || DEFAULT_MARKETING_FROM;
}

/** Inbox that receives public contact-form mail. */
export function contactInboxAddress(): string {
  const configured = process.env.CONTACT_EMAIL?.trim();
  return configured || DEFAULT_CONTACT_EMAIL;
}

/** Reply-To for outbound job-match, promotional, and other TempChair mail. */
export function emailReplyTo(): string {
  const configured = process.env.EMAIL_REPLY_TO?.trim();
  return configured || DEFAULT_REPLY_TO;
}

/** Resend payload for job-match and promotional sends, including Reply-To. */
export function outboundMarketingEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}): {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  replyTo: string;
} {
  return {
    from: marketingFromAddress(),
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
    headers: input.headers,
    replyTo: emailReplyTo(),
  };
}

export function physicalMailingAddress(): string {
  const configured = process.env.EMAIL_PHYSICAL_ADDRESS?.trim();
  return configured || DEFAULT_PHYSICAL_ADDRESS;
}

export function publicSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.tempchair.com";
  return configured.replace(/\/$/, "");
}

export function chunkItems<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new Error("Chunk size must be at least 1.");
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export function resolveScope(value: string | null | undefined, fallback: EmailScope): EmailScope {
  if (value === "all" || value === "job_alerts" || value === "marketing") return value;
  return fallback;
}

export type OneClickInput = {
  contentType: string | null;
  body: string;
  token: string | null;
  scope: string | null;
};

export function isOneClickBody(body: string): boolean {
  const trimmed = body.trim();
  if (trimmed === "List-Unsubscribe=One-Click") return true;
  try {
    return new URLSearchParams(trimmed).get("List-Unsubscribe") === "One-Click";
  } catch {
    return false;
  }
}

export function parseOneClickUnsubscribe(
  input: OneClickInput,
): { ok: true; token: string; scope: EmailScope } | { ok: false; status: number; error: string } {
  const contentType = (input.contentType ?? "").toLowerCase();
  if (!contentType.includes("application/x-www-form-urlencoded")) {
    return { ok: false, status: 400, error: "Invalid request" };
  }
  if (!isOneClickBody(input.body)) {
    return { ok: false, status: 400, error: "Invalid request" };
  }
  const token = canonicalizeToken(input.token);
  if (!token) return { ok: false, status: 400, error: "Invalid request" };
  return { ok: true, token, scope: resolveScope(input.scope, "all") };
}

export async function handleOneClickUnsubscribe(
  input: OneClickInput,
  mutate: (token: string, scope: EmailScope) => Promise<"updated" | "missing" | "unavailable">,
): Promise<{ status: number; body: string }> {
  const parsed = parseOneClickUnsubscribe(input);
  if (!parsed.ok) return { status: parsed.status, body: parsed.error };
  const result = await mutate(parsed.token, parsed.scope);
  if (result === "missing") return { status: 404, body: "Unknown token" };
  if (result === "unavailable") return { status: 503, body: "Unavailable" };
  return { status: 200, body: "Unsubscribed" };
}

export const ONE_CLICK_UNSUBSCRIBE_PATH = "/api/email/one-click-unsubscribe";

/**
 * Gmail/Yahoo POST application/x-www-form-urlencoded to the List-Unsubscribe URL.
 * Next.js server actions on the same path send a next-action header and must not be rewritten.
 */
export function shouldRewriteUnsubscribePost(input: {
  method: string;
  pathname: string;
  contentType: string | null;
  nextAction: string | null;
}): boolean {
  if (input.method.toUpperCase() !== "POST") return false;
  const path = input.pathname.length > 1 ? input.pathname.replace(/\/+$/, "") : input.pathname;
  if (path !== "/unsubscribe") return false;
  if (input.nextAction) return false;
  return (input.contentType ?? "").toLowerCase().includes("application/x-www-form-urlencoded");
}

export function unsubscribeStatusMessage(action: string, scope: string): string | null {
  if (action !== "unsubscribe" && action !== "resubscribe") return null;
  if (action === "unsubscribe") {
    if (scope === "job_alerts") return "Job-match alerts are off.";
    if (scope === "marketing") return "Promotional emails are off.";
    return "You are unsubscribed from job-match alerts and promotional emails.";
  }
  if (scope === "job_alerts") return "Job-match alerts are on again.";
  if (scope === "marketing") return "Promotional emails are on again.";
  return "Job-match alerts and promotional emails are on again.";
}

export type AudienceName = "job_alerts" | "marketing";
export type SpecialtyFilter = "All" | "Hygienist" | "Assistant" | "Dentist";
export type PromoKind = "promotion" | "job_spotlight";
export type TargetGroup = "professionals" | "clinics" | "both";

export type AdminAudienceFilters = {
  audience: AudienceName;
  specialty: SpecialtyFilter;
  location: string;
  target?: TargetGroup;
};

export type AdminEmailDraft = AdminAudienceFilters & {
  kind: PromoKind;
  subject: string;
  message: string;
};

function readString(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  return typeof value === "string" ? value : "";
}

export function parseAdminAudienceFilters(
  input: unknown,
): { ok: true; filters: AdminAudienceFilters } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid request." };
  const raw = input as Record<string, unknown>;
  const audience = raw.audience === "marketing" || raw.audience === "job_alerts" ? raw.audience : null;
  if (!audience) return { ok: false, error: "Choose who should receive this email." };
  const target =
    raw.target === "clinics" || raw.target === "both" || raw.target === "professionals"
      ? raw.target
      : raw.target === undefined || raw.target === null || raw.target === ""
        ? "professionals"
        : null;
  if (!target) return { ok: false, error: "Choose a target group." };
  const specialty =
    target === "clinics"
      ? "All"
      : raw.specialty === "All" ||
          raw.specialty === "Hygienist" ||
          raw.specialty === "Assistant" ||
          raw.specialty === "Dentist"
        ? raw.specialty
        : null;
  if (!specialty) return { ok: false, error: "Choose a specialty." };
  const location = readString(raw, "location").trim();
  if (location.length > 120) return { ok: false, error: "Location filter must be 120 characters or fewer." };
  return { ok: true, filters: { audience, specialty, location, target } };
}

export function parseAdminEmailDraft(
  input: unknown,
): { ok: true; draft: AdminEmailDraft } | { ok: false; error: string } {
  const filters = parseAdminAudienceFilters(input);
  if (!filters.ok) return filters;
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid request." };
  const raw = input as Record<string, unknown>;
  const kind = raw.kind === "job_spotlight" || raw.kind === "promotion" ? raw.kind : null;
  if (!kind) return { ok: false, error: "Choose an email type." };
  const subject = readString(raw, "subject").replace(/[\r\n]+/g, " ").trim();
  if (!subject) return { ok: false, error: "Subject is required." };
  if (subject.length > 200) return { ok: false, error: "Subject must be 200 characters or fewer." };
  const message = readString(raw, "message").replace(/\r\n/g, "\n").trim();
  if (!message) return { ok: false, error: "Message is required." };
  if (message.length > 8000) return { ok: false, error: "Message must be 8,000 characters or fewer." };
  return { ok: true, draft: { ...filters.filters, kind, subject, message } };
}

export function explicitSendConfirmed(confirm: unknown): boolean {
  return confirm === true;
}
