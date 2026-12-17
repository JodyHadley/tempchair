/**
 * Normalize a user-supplied website URL. Returns:
 * - null for empty input
 * - an http(s) URL string (adding https:// when no scheme is given)
 * - undefined when the value is not a safe http(s) URL (e.g. javascript:, data:)
 */
export function normalizeWebsiteUrl(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 2048) return undefined;
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : "https://" + trimmed;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    if (!url.hostname) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

/** For rendering: return the URL only if it is http(s), otherwise null (render as plain text). */
export function safeExternalHref(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = normalizeWebsiteUrl(value);
  return normalized ?? null;
}
