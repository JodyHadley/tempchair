const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function toDate(value: Date | string | number): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * Format a job's posted time from `createdAt` so listings never keep a stale
 * stored string such as "Just now".
 */
export function formatRelativePostedTime(
  createdAt: Date | string | number,
  now: Date | string | number = new Date(),
): string {
  const created = toDate(createdAt);
  const current = toDate(now);
  if (Number.isNaN(created.getTime()) || Number.isNaN(current.getTime())) {
    return "";
  }

  const diffMs = current.getTime() - created.getTime();
  if (diffMs < MINUTE_MS) return "Just now";

  const minutes = Math.floor(diffMs / MINUTE_MS);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(diffMs / HOUR_MS);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;

  const days = Math.floor(diffMs / DAY_MS);
  if (days < 7) return days === 1 ? "1 day ago" : `${days} days ago`;

  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
  }

  return created.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
