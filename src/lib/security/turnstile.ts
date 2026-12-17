import "server-only";

import { TURNSTILE_FIELD, verifyTurnstileToken, type TurnstileOutcome } from "./turnstile-core";

export { TURNSTILE_FIELD };

/** Read the Turnstile token from FormData (field "cf-turnstile-response") and verify it. */
export async function verifyTurnstileFromForm(
  formData: FormData,
  remoteIp?: string,
): Promise<TurnstileOutcome> {
  const raw = formData.get(TURNSTILE_FIELD);
  return verifyTurnstileToken(typeof raw === "string" ? raw : null, {
    secret: process.env.TURNSTILE_SECRET_KEY,
    isProduction: process.env.NODE_ENV === "production",
    remoteIp,
  });
}
