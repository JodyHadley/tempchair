"use server";

/**
 * Typed stand-in for the sign-in server action on `phase1/backend-hardening`.
 *
 * Replace this module with that action. The sign-in form only depends on
 * `signInWithPassword` and `SignInActionResult`. This stub does not
 * authenticate and does not set a session; `{ ok: true }` means "no gate
 * failure", and the form still signs in with the existing browser client
 * until the backend action owns the session.
 */
export type SignInErrorCode =
  | "email_not_confirmed"
  | "rate_limited"
  | "captcha_failed";

export type SignInActionResult =
  | { ok: true }
  | { ok: false; code: SignInErrorCode };

export type SignInActionInput = {
  email: string;
  password: string;
  /** Set when a CAPTCHA widget is mounted above the submit button. */
  captchaToken?: string;
};

export async function signInWithPassword(
  input: SignInActionInput,
): Promise<SignInActionResult> {
  void input;
  return { ok: true };
}
