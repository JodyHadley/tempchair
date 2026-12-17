/** Result contract shared with the frontend for sign-up, sign-in and resend. */
export type AuthErrorCode =
  | "captcha_failed"
  | "rate_limited"
  | "invalid_input"
  | "invalid_credentials"
  | "email_not_confirmed"
  | "server_error";

export type AuthActionResult =
  | { ok: true; redirectTo?: string }
  | { ok: false; code: AuthErrorCode; retryAfter?: number };
