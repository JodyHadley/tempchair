export type TurnstileOutcome = "ok" | "skipped" | "failed";

export const TURNSTILE_FIELD = "cf-turnstile-response";
const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Verify a Turnstile token server-side.
 * - Secret unset: skipped outside production, failed (closed) in production.
 * - Missing token or unsuccessful verification: failed.
 * - Network/parse error talking to Cloudflare: failed.
 */
export async function verifyTurnstileToken(
  token: string | null | undefined,
  opts: {
    secret: string | undefined;
    isProduction: boolean;
    remoteIp?: string;
    fetchImpl?: typeof fetch;
  },
): Promise<TurnstileOutcome> {
  const secret = opts.secret?.trim();
  if (!secret) return opts.isProduction ? "failed" : "skipped";
  if (!token || typeof token !== "string") return "failed";

  const body = new URLSearchParams({ secret, response: token });
  if (opts.remoteIp && opts.remoteIp !== "unknown") body.set("remoteip", opts.remoteIp);

  try {
    const res = await (opts.fetchImpl ?? fetch)(SITEVERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return "failed";
    const data = (await res.json()) as { success?: boolean };
    return data.success === true ? "ok" : "failed";
  } catch {
    return "failed";
  }
}
