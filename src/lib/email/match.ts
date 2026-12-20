import {
  canSendClinicEmail,
  canSendEmail,
  isUnsubscribeToken,
  normalizeEmail,
  type AdminAudienceFilters,
  type EmailKind,
} from "@/lib/email/core";
import { isPublicOpenJob } from "@/lib/jobs/expiration";

const TEST_EMAIL_DOMAIN = "tempchair.test";

/** Same reserved domain as scripts/lib/test-data-core.ts. */
export function isTestEmailAddress(email: string | null | undefined): boolean {
  return normalizeEmail(email).endsWith("@" + TEST_EMAIL_DOMAIN);
}

export function isTestIdentity(worker: { isTest: boolean; email: string }): boolean {
  return worker.isTest || isTestEmailAddress(worker.email);
}

/** A test clinic's jobs are test traffic even when the job row was not flagged. */
export function jobAlertsAreTestTraffic(jobIsTest: boolean, clinicIsTest: boolean): boolean {
  return jobIsTest || clinicIsTest;
}

const STATE_NAMES: Record<string, string> = {
  alabama: "AL",
  alaska: "AK",
  arizona: "AZ",
  arkansas: "AR",
  california: "CA",
  colorado: "CO",
  connecticut: "CT",
  delaware: "DE",
  "district of columbia": "DC",
  florida: "FL",
  georgia: "GA",
  hawaii: "HI",
  idaho: "ID",
  illinois: "IL",
  indiana: "IN",
  iowa: "IA",
  kansas: "KS",
  kentucky: "KY",
  louisiana: "LA",
  maine: "ME",
  maryland: "MD",
  massachusetts: "MA",
  michigan: "MI",
  minnesota: "MN",
  mississippi: "MS",
  missouri: "MO",
  montana: "MT",
  nebraska: "NE",
  nevada: "NV",
  "new hampshire": "NH",
  "new jersey": "NJ",
  "new mexico": "NM",
  "new york": "NY",
  "north carolina": "NC",
  "north dakota": "ND",
  ohio: "OH",
  oklahoma: "OK",
  oregon: "OR",
  pennsylvania: "PA",
  "rhode island": "RI",
  "south carolina": "SC",
  "south dakota": "SD",
  tennessee: "TN",
  texas: "TX",
  utah: "UT",
  vermont: "VT",
  virginia: "VA",
  washington: "WA",
  "west virginia": "WV",
  wisconsin: "WI",
  wyoming: "WY",
};

const STATE_CODES = new Set(Object.values(STATE_NAMES));

/** Cities where TempChair temps commonly cross town lines. Used only for automatic job alerts. */
const TREASURE_VALLEY = new Set([
  "boise",
  "meridian",
  "eagle",
  "nampa",
  "caldwell",
  "kuna",
  "star",
  "garden city",
  "middleton",
  "emmett",
]);

export type ParsedLocation = { city: string; state: string; normalized: string };

export function parseLocation(raw: string | null | undefined): ParsedLocation {
  const normalized = (raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return { city: "", state: "", normalized: "" };

  const named = STATE_NAMES[normalized];
  if (named) return { city: "", state: named, normalized };

  if (/^[a-z]{2}$/.test(normalized) && STATE_CODES.has(normalized.toUpperCase())) {
    return { city: "", state: normalized.toUpperCase(), normalized };
  }

  const comma = normalized.match(/^(.*?),\s*(.+)$/);
  if (comma) {
    const city = comma[1].trim();
    const right = comma[2].trim();
    if (/^[a-z]{2}$/.test(right) && STATE_CODES.has(right.toUpperCase())) {
      return { city, state: right.toUpperCase(), normalized };
    }
    if (STATE_NAMES[right]) return { city, state: STATE_NAMES[right], normalized };
  }

  const parts = normalized.split(" ");
  const last = parts[parts.length - 1] ?? "";
  if (parts.length >= 2 && /^[a-z]{2}$/.test(last) && STATE_CODES.has(last.toUpperCase())) {
    return { city: parts.slice(0, -1).join(" "), state: last.toUpperCase(), normalized };
  }
  for (const [name, code] of Object.entries(STATE_NAMES)) {
    if (normalized.endsWith(" " + name)) {
      return { city: normalized.slice(0, -(name.length + 1)).trim(), state: code, normalized };
    }
  }

  return { city: normalized, state: "", normalized };
}

/**
 * Job-alert match. Blank worker or clinic locations are included so an empty
 * profile field does not silently drop someone. Same state matches (Boise and
 * Meridian). Treasure Valley city names match each other when a state is missing.
 */
export function locationsMatch(workerLocation: string, clinicLocation: string): boolean {
  const worker = parseLocation(workerLocation);
  const clinic = parseLocation(clinicLocation);
  if (!worker.normalized || !clinic.normalized) return true;
  if (worker.state && clinic.state) {
    if (worker.state === clinic.state) return true;
    return false;
  }
  if (worker.city && clinic.city && TREASURE_VALLEY.has(worker.city) && TREASURE_VALLEY.has(clinic.city)) {
    return true;
  }
  if (worker.city && clinic.city && (worker.city === clinic.city || worker.city.includes(clinic.city) || clinic.city.includes(worker.city))) {
    return true;
  }
  if (worker.normalized.includes(clinic.normalized) || clinic.normalized.includes(worker.normalized)) return true;
  return false;
}

/**
 * Admin location box. Blank worker locations stay included. A city filter does
 * not expand to the whole state; a state name or code does.
 */
export function matchesLocationFilter(workerLocation: string, filter: string): boolean {
  const needleRaw = filter.trim();
  if (!needleRaw) return true;
  if (!workerLocation.trim()) return true;
  const worker = parseLocation(workerLocation);
  const needle = parseLocation(needleRaw);
  if (needle.state && !needle.city) return worker.state === needle.state;
  if (needle.city) {
    if (needle.state && worker.state && worker.state !== needle.state) return false;
    return (
      worker.city === needle.city ||
      worker.city.includes(needle.city) ||
      needle.city.includes(worker.city) ||
      worker.normalized.includes(needle.city)
    );
  }
  return worker.normalized.includes(needle.normalized);
}

export type MailWorker = {
  id: string;
  email: string;
  firstName: string;
  specialty: "Hygienist" | "Assistant" | "Dentist";
  location: string;
  isTest: boolean;
  jobAlertsOptIn: boolean;
  marketingOptIn: boolean;
  unsubscribedAt: Date | null;
  unsubscribeToken: string;
};

export type JobAlertJob = {
  type: "Hygienist" | "Assistant" | "Dentist";
  isTest: boolean;
  status: "open" | "filled" | "completed" | "cancelled";
  expiresAt: Date | null;
  endDate: Date;
  clinicLocation: string;
};

export function jobIsNotifiable(job: JobAlertJob, now = new Date()): boolean {
  return isPublicOpenJob(job, now);
}

function suppressed(worker: MailWorker, suppressedEmails: ReadonlySet<string>): boolean {
  return suppressedEmails.has(normalizeEmail(worker.email));
}

function passesSendGate(worker: MailWorker, kind: EmailKind, suppressedEmails: ReadonlySet<string>): boolean {
  if (!normalizeEmail(worker.email).includes("@")) return false;
  if (!isUnsubscribeToken(worker.unsubscribeToken)) return false;
  return canSendEmail({
    kind,
    jobAlertsOptIn: worker.jobAlertsOptIn,
    marketingOptIn: worker.marketingOptIn,
    unsubscribedAt: worker.unsubscribedAt,
    suppressed: suppressed(worker, suppressedEmails),
  });
}

export function filterJobAlertRecipients(
  workers: readonly MailWorker[],
  job: JobAlertJob,
  suppressedEmails: ReadonlySet<string>,
  now = new Date(),
): MailWorker[] {
  if (!jobIsNotifiable(job, now)) return [];
  return workers.filter((worker) => {
    if (worker.specialty !== job.type) return false;
    if (isTestIdentity(worker) !== job.isTest) return false;
    if (!passesSendGate(worker, "job_alerts", suppressedEmails)) return false;
    return locationsMatch(worker.location, job.clinicLocation);
  });
}

export function filterAdminAudience(
  workers: readonly MailWorker[],
  filters: AdminAudienceFilters,
  suppressedEmails: ReadonlySet<string>,
): MailWorker[] {
  if ((filters.target ?? "professionals") === "clinics") return [];
  return workers.filter((worker) => {
    if (isTestIdentity(worker)) return false;
    if (filters.specialty !== "All" && worker.specialty !== filters.specialty) return false;
    if (!passesSendGate(worker, filters.audience, suppressedEmails)) return false;
    if (filters.location.trim() && !matchesLocationFilter(worker.location, filters.location)) return false;
    return true;
  });
}

export type MailClinic = {
  id: string;
  email: string;
  name: string;
  contactName: string;
  location: string;
  claimed: boolean;
  isTest: boolean;
  marketingOptIn: boolean;
  unsubscribedAt: Date | null;
  unsubscribeToken: string | null;
};

export function clinicGreetingName(clinic: { contactName: string; name: string }): string {
  const contact = clinic.contactName.replace(/[\r\n]+/g, " ").trim();
  if (contact) return contact;
  return clinic.name.replace(/[\r\n]+/g, " ").trim() || "there";
}

function clinicPassesSendGate(clinic: MailClinic, suppressedEmails: ReadonlySet<string>): boolean {
  if (!clinic.claimed) return false;
  if (!normalizeEmail(clinic.email).includes("@")) return false;
  if (!clinic.unsubscribeToken || !isUnsubscribeToken(clinic.unsubscribeToken)) return false;
  return canSendClinicEmail({
    marketingOptIn: clinic.marketingOptIn,
    unsubscribedAt: clinic.unsubscribedAt,
    suppressed: suppressedEmails.has(normalizeEmail(clinic.email)),
  });
}

/** Claimed clinics only. Unclaimed directory listings are never emailed. */
export function filterAdminClinicAudience(
  clinics: readonly MailClinic[],
  filters: AdminAudienceFilters,
  suppressedEmails: ReadonlySet<string>,
): MailClinic[] {
  if ((filters.target ?? "professionals") === "professionals") return [];
  if (filters.audience !== "marketing") return [];
  return clinics.filter((clinic) => {
    if (!clinic.claimed) return false;
    if (isTestIdentity(clinic)) return false;
    if (!clinicPassesSendGate(clinic, suppressedEmails)) return false;
    if (filters.location.trim() && !matchesLocationFilter(clinic.location, filters.location)) return false;
    return true;
  });
}

export function dedupeAdminRecipients<T extends { email: string }>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const row of rows) {
    const email = normalizeEmail(row.email);
    if (!email || seen.has(email)) continue;
    seen.add(email);
    unique.push(row);
  }
  return unique;
}
