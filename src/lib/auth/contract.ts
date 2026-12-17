/**
 * Shared shape for the Phase 1 auth actions Backend is adding.
 * Placeholder implementations live in `auth-actions.ts` (`signUp`,
 * `resendConfirmation`) and `sign-in-action.ts` (`signInWithPassword`).
 */

/** httpOnly cookie set by the sign-up action before it redirects to /sign-up/check-email. */
export const SIGNUP_EMAIL_COOKIE = "tc_signup_email";

export type AuthErrorCode =
  | "captcha_failed"
  | "rate_limited"
  | "invalid_input"
  | "email_not_confirmed"
  | "invalid_credentials"
  | "server_error"
  | "password_pwned";

export type AuthFailure = {
  ok: false;
  code: AuthErrorCode;
  /** Seconds until the blocked action can be tried again. */
  retryAfter?: number;
  /** Present when `code` is `invalid_input`. Keys match form field names. */
  fieldErrors?: Record<string, string>;
};

/** Session is set by the server action. `redirectTo` falls back to `/dashboard` in the form. */
export type SignInSuccess = {
  ok: true;
  redirectTo?: string;
};

export type ResendConfirmationResult =
  | { ok: true }
  | { ok: false; code: "rate_limited"; retryAfter?: number }
  | { ok: false; code: "captcha_failed" };

/** Lifetime of SIGNUP_EMAIL_COOKIE, in seconds (30 minutes). */
export const SIGNUP_EMAIL_COOKIE_MAX_AGE = 60 * 30;

/** Sign-up redirects to /sign-up/check-email on success, so it only ever returns a failure. */
export type SignUpResult = AuthFailure;

/** Error codes the confirm route can put on /auth/confirm/error?code=... */
export type ConfirmErrorCode = "missing" | "expired" | "invalid";
