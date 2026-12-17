/**
 * Pure helpers shared by scripts/test-data/create.ts, scripts/purge-demo-accounts.ts
 * and the unit tests. No database, network, or env access here.
 */
import { randomInt } from "node:crypto";

/**
 * Reserved test email domain. RFC 2606 / RFC 6761 reserve the .test TLD, so it is never
 * delegated and can never be a real inbox. GoTrue accepts it: the 6 original demo
 * accounts used @test.com, which was created through the same admin API.
 */
export const TEST_EMAIL_DOMAIN = "tempchair.test";

export const DEMO_EMAILS = [
  "sarah@test.com",
  "michael@test.com",
  "emily@test.com",
  "boise@test.com",
  "eagle@test.com",
  "meridian@test.com",
] as const;

/** Seed profile IDs of the demo accounts (prisma/seed.ts). Directory clinics b...0004+ are NOT included. */
export const DEMO_WORKER_IDS = [
  "a0000000-0000-0000-0000-000000000001",
  "a0000000-0000-0000-0000-000000000002",
  "a0000000-0000-0000-0000-000000000003",
] as const;
export const DEMO_CLINIC_IDS = [
  "b0000000-0000-0000-0000-000000000001",
  "b0000000-0000-0000-0000-000000000002",
  "b0000000-0000-0000-0000-000000000003",
] as const;

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function isTestEmail(email: string | null | undefined): boolean {
  return normalizeEmail(email).endsWith("@" + TEST_EMAIL_DOMAIN);
}

export function testEmail(localPart: string): string {
  return localPart.trim().toLowerCase() + "@" + TEST_EMAIL_DOMAIN;
}

const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!#%*+-=?@";
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

function pick(chars: string): string {
  return chars[randomInt(chars.length)];
}

/** Strong random password (24 chars, all four classes), from crypto randomness. */
export function generatePassword(length = 24): string {
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < length) chars.push(pick(ALL));
  // Fisher-Yates shuffle with crypto randomness.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** One distinct password per account. Throws if uniqueness cannot be reached. */
export function generateUniquePasswords(count: number): string[] {
  const set = new Set<string>();
  for (let tries = 0; set.size < count; tries++) {
    if (tries > count * 20 + 100) throw new Error("Could not generate unique passwords.");
    set.add(generatePassword());
  }
  return [...set];
}

export type LoginRow = { email: string; role: "worker" | "clinic" | "admin"; password: string };

function csvCell(v: string): string {
  return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

export function loginsToCsv(rows: LoginRow[]): string {
  return ["email,role,password", ...rows.map((r) => [r.email, r.role, r.password].map(csvCell).join(","))].join("\n") + "\n";
}

// ── Purge planning ──────────────────────────────────────────────────────────

export type WorkerRow = { id: string; email: string; authUserId: string | null; isTest: boolean };
export type ClinicRow = { id: string; email: string; authUserId: string | null; isTest: boolean };
export type JobRow = { id: string; clinicId: string; isTest: boolean };
export type ApplicationRow = { id: string; jobId: string; workerId: string; isTest: boolean };
export type MessageRow = { id: string; applicationId: string; isTest: boolean };
export type CredentialRow = { id: string; workerId: string; isTest: boolean; fileUrl: string | null };
export type ReviewRow = {
  id: string;
  jobId: string;
  fromWorkerId: string | null;
  toWorkerId: string | null;
  fromClinicId: string | null;
  toClinicId: string | null;
  isTest: boolean;
};
export type AuthUserRow = { id: string; email: string };

export type Snapshot = {
  workers: WorkerRow[];
  clinics: ClinicRow[];
  jobs: JobRow[];
  applications: ApplicationRow[];
  messages: MessageRow[];
  credentials: CredentialRow[];
  reviews: ReviewRow[];
  authUsers: AuthUserRow[];
};

export type PurgeMode = "demo" | "test-data";

export type PurgePlan = {
  mode: PurgeMode;
  workerIds: string[];
  clinicIds: string[];
  jobIds: string[];
  applicationIds: string[];
  messageIds: string[];
  credentialIds: string[];
  credentialFiles: string[];
  reviewIds: string[];
  authUsers: AuthUserRow[];
  notes: {
    /** Applications by profiles outside the purge set, on jobs that will be deleted. */
    outsideApplicationsOnDeletedJobs: number;
    /** Reviews written by or about profiles outside the purge set that will be deleted. */
    outsideReviewsDeleted: number;
  };
};

/**
 * Decide exactly which rows go.
 * - demo: the 6 demo emails (profile email, or linked auth user's email) or their seed IDs.
 * - test-data: any row with is_test = true, any profile whose email or linked auth user's email
 *   is on the reserved test domain, and any auth user on that domain.
 * Dependents are then pulled in so no foreign key (all RESTRICT except reviews -> profiles,
 * which are SET NULL) blocks the delete and nothing tied to a purged account is left behind.
 */
export function planPurge(mode: PurgeMode, snap: Snapshot): PurgePlan {
  const authEmailById = new Map(snap.authUsers.map((u) => [u.id, normalizeEmail(u.email)]));
  const demoEmails = new Set<string>(DEMO_EMAILS);
  const demoWorkerIds = new Set<string>(DEMO_WORKER_IDS);
  const demoClinicIds = new Set<string>(DEMO_CLINIC_IDS);

  const profileMatches = (p: { id: string; email: string; authUserId: string | null; isTest: boolean }, kind: "worker" | "clinic") => {
    const linked = p.authUserId ? authEmailById.get(p.authUserId) : undefined;
    if (mode === "demo") {
      const ids = kind === "worker" ? demoWorkerIds : demoClinicIds;
      return ids.has(p.id) || demoEmails.has(normalizeEmail(p.email)) || (linked !== undefined && demoEmails.has(linked));
    }
    return p.isTest || isTestEmail(p.email) || (linked !== undefined && isTestEmail(linked));
  };

  const workers = new Set(snap.workers.filter((w) => profileMatches(w, "worker")).map((w) => w.id));
  const clinics = new Set(snap.clinics.filter((c) => profileMatches(c, "clinic")).map((c) => c.id));

  const flag = (isTest: boolean) => mode === "test-data" && isTest;

  const jobs = new Set(snap.jobs.filter((j) => flag(j.isTest) || clinics.has(j.clinicId)).map((j) => j.id));
  const apps = new Set(
    snap.applications.filter((a) => flag(a.isTest) || jobs.has(a.jobId) || workers.has(a.workerId)).map((a) => a.id),
  );
  const messages = new Set(snap.messages.filter((m) => flag(m.isTest) || apps.has(m.applicationId)).map((m) => m.id));
  const creds = snap.credentials.filter((c) => flag(c.isTest) || workers.has(c.workerId));
  const reviews = new Set(
    snap.reviews
      .filter(
        (r) =>
          flag(r.isTest) ||
          jobs.has(r.jobId) ||
          (r.fromWorkerId !== null && workers.has(r.fromWorkerId)) ||
          (r.toWorkerId !== null && workers.has(r.toWorkerId)) ||
          (r.fromClinicId !== null && clinics.has(r.fromClinicId)) ||
          (r.toClinicId !== null && clinics.has(r.toClinicId)),
      )
      .map((r) => r.id),
  );

  const linkedAuthIds = new Set<string>();
  for (const w of snap.workers) if (workers.has(w.id) && w.authUserId) linkedAuthIds.add(w.authUserId);
  for (const c of snap.clinics) if (clinics.has(c.id) && c.authUserId) linkedAuthIds.add(c.authUserId);
  const authUsers = snap.authUsers.filter((u) => {
    const e = normalizeEmail(u.email);
    if (mode === "demo") return demoEmails.has(e) || linkedAuthIds.has(u.id);
    return isTestEmail(e) || linkedAuthIds.has(u.id);
  });

  const outsideApplicationsOnDeletedJobs = snap.applications.filter(
    (a) => apps.has(a.id) && jobs.has(a.jobId) && !workers.has(a.workerId),
  ).length;
  const outsideReviewsDeleted = snap.reviews.filter((r) => {
    if (!reviews.has(r.id)) return false;
    const fromOutside =
      (r.fromWorkerId !== null && !workers.has(r.fromWorkerId)) || (r.fromClinicId !== null && !clinics.has(r.fromClinicId));
    const toOutside =
      (r.toWorkerId !== null && !workers.has(r.toWorkerId)) || (r.toClinicId !== null && !clinics.has(r.toClinicId));
    return fromOutside || toOutside;
  }).length;

  return {
    mode,
    workerIds: [...workers],
    clinicIds: [...clinics],
    jobIds: [...jobs],
    applicationIds: [...apps],
    messageIds: [...messages],
    credentialIds: creds.map((c) => c.id),
    credentialFiles: creds.map((c) => c.fileUrl).filter((f): f is string => !!f),
    reviewIds: [...reviews],
    authUsers,
    notes: { outsideApplicationsOnDeletedJobs, outsideReviewsDeleted },
  };
}

export function planIsEmpty(p: PurgePlan): boolean {
  return (
    p.workerIds.length + p.clinicIds.length + p.jobIds.length + p.applicationIds.length +
    p.messageIds.length + p.credentialIds.length + p.reviewIds.length + p.authUsers.length === 0
  );
}
