/** TempChair listings use Idaho calendar days for date-only job fields. */
export const JOB_CALENDAR_TIME_ZONE = "America/Boise";

export type JobDateValue = Date | string;

export type JobExpirationFields = {
  status?: string | null;
  expiresAt?: JobDateValue | null;
  endDate: JobDateValue;
};

function toDate(value: JobDateValue): Date {
  return value instanceof Date ? value : new Date(value);
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Calendar YYYY-MM-DD for a stored date-only value (HTML dates are UTC midnight). */
export function storedCalendarDateKey(value: JobDateValue): string {
  const date = toDate(value);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** Today's calendar date in the TempChair market timezone. */
export function calendarDateInTimeZone(
  now: Date = new Date(),
  timeZone: string = JOB_CALENDAR_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function utcMidnightFromDateKey(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

export function isUtcMidnight(value: JobDateValue): boolean {
  const date = toDate(value);
  return (
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  );
}

function isCalendarDatePast(value: JobDateValue, now: Date): boolean {
  return storedCalendarDateKey(value) < calendarDateInTimeZone(now);
}

function isExpiresAtPast(expiresAt: JobDateValue, now: Date): boolean {
  // Date-only expiresAt values are stored as UTC midnight (copied from endDate).
  // Keep those listings active through the end of that calendar day.
  if (isUtcMidnight(expiresAt)) {
    return isCalendarDatePast(expiresAt, now);
  }
  return toDate(expiresAt).getTime() <= now.getTime();
}

/**
 * A job is expired when `expiresAt` is in the past or `endDate` is before today.
 * A job ending today stays active through the end of that calendar day.
 */
export function isJobExpired(job: JobExpirationFields, now: Date = new Date()): boolean {
  if (isCalendarDatePast(job.endDate, now)) return true;
  if (job.expiresAt) return isExpiresAtPast(job.expiresAt, now);
  return false;
}

/** Open listings whose deadline has passed. Filled/completed/cancelled keep their own status. */
export function isExpiredOpenJob(job: JobExpirationFields, now: Date = new Date()): boolean {
  return job.status === "open" && isJobExpired(job, now);
}

export function isPublicOpenJob(job: JobExpirationFields, now: Date = new Date()): boolean {
  return job.status === "open" && !isJobExpired(job, now);
}

export function jobAcceptsApplications(
  job: JobExpirationFields | null | undefined,
  now: Date = new Date(),
): boolean {
  return Boolean(job && isPublicOpenJob(job, now));
}

export function applicationGuardError(
  job: JobExpirationFields | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!jobAcceptsApplications(job, now)) {
    return "This position is no longer accepting applications.";
  }
  return null;
}

export function selectPublicOpenJobs<T extends JobExpirationFields>(
  jobs: readonly T[],
  now: Date = new Date(),
): T[] {
  return jobs.filter((job) => isPublicOpenJob(job, now));
}

export function displayJobStatus(
  job: JobExpirationFields,
  now: Date = new Date(),
): string {
  if (isExpiredOpenJob(job, now)) return "expired";
  return job.status ?? "open";
}

/**
 * Prisma `where` for live public/open jobs. Pair with `selectPublicOpenJobs`
 * so date-only and timestamp edge cases stay consistent.
 */
export function publicOpenJobsWhere(now: Date = new Date()) {
  const todayStart = utcMidnightFromDateKey(calendarDateInTimeZone(now));
  return {
    status: "open" as const,
    endDate: { gte: todayStart },
    OR: [
      { expiresAt: null },
      { expiresAt: { gt: now } },
      // Date-only expiresAt copied from endDate is stored as UTC midnight.
      { expiresAt: todayStart },
    ],
  };
}

/** Prisma `where` for open jobs whose deadline has passed. */
export function expiredOpenJobsWhere(now: Date = new Date()) {
  const todayStart = utcMidnightFromDateKey(calendarDateInTimeZone(now));
  return {
    status: "open" as const,
    OR: [
      { endDate: { lt: todayStart } },
      {
        AND: [
          { expiresAt: { not: null } },
          { expiresAt: { lte: now } },
          { NOT: { expiresAt: todayStart } },
        ],
      },
    ],
  };
}
