import { createHash } from "node:crypto";

export { PASSWORD_PWNED_MESSAGE } from "@/lib/auth/pwned-messages";

export const PWNED_RANGE_URL = "https://api.pwnedpasswords.com/range/";
export const PWNED_TIMEOUT_MS = 2500;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Check a password against the HaveIBeenPwned Pwned Passwords range API (k-anonymity).
 * Only the first 5 hex characters of the SHA-1 are sent; the password and full hash never leave the server.
 * Returns true when the password appears at least once. Padding entries (count 0) are ignored.
 * Fails open: on timeout, network error, or a non-200 response it returns false and logs a warning
 * that contains neither the password nor the hash.
 */
export async function isPasswordPwned(
  password: string,
  fetchImpl: FetchLike = fetch,
  timeoutMs: number = PWNED_TIMEOUT_MS,
): Promise<boolean> {
  const sha1 = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(PWNED_RANGE_URL + prefix, {
      method: "GET",
      headers: { "Add-Padding": "true" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn("Leaked-password check unavailable (HTTP " + res.status + "); allowing password.");
      return false;
    }
    const body = await res.text();
    for (const raw of body.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const sep = line.indexOf(":");
      if (sep < 0) continue;
      if (line.slice(0, sep).trim().toUpperCase() !== suffix) continue;
      const count = Number.parseInt(line.slice(sep + 1).trim(), 10);
      return Number.isFinite(count) && count >= 1;
    }
    return false;
  } catch (err) {
    const reason = err instanceof Error && err.name === "AbortError" ? "timeout" : "network error";
    console.warn("Leaked-password check unavailable (" + reason + "); allowing password.");
    return false;
  } finally {
    clearTimeout(timer);
  }
}
