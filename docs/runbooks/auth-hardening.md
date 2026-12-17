# Runbook: sign-up email verification, CAPTCHA and rate limiting (Phase 1)

**Approved by Jody (Dec 16, 2026):** Cloudflare Turnstile for the sign-up CAPTCHA, with rate limits
stored in the existing Postgres database (`rate_limits`). The Turnstile site and keys still need to be
created in Cloudflare; `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` go in Vercel env.

## What changed

- Sign-up no longer auto-confirms. Accounts are created with `email_confirm: false`, and Supabase
  sends its **Confirm signup** email. Until the email is confirmed, sign-in fails with
  `email_not_confirmed`.
- `signUp(formData)` and `resendConfirmation(formData)` verify a Cloudflare Turnstile
  token from the FormData field `cf-turnstile-response`.
- Sign-in goes through the server action `signInWithPassword({ email, password })` in
  `src/lib/auth/sign-in-action.ts`, which sets the session cookies and applies rate limits.
  No Turnstile on sign-in.
- `GET /auth/confirm?token_hash=...&type=email` verifies the link with `verifyOtp`, signs out any
  session it created, and redirects to `/sign-in?verified=1`. On failure it redirects to
  `/auth/confirm/error?code=missing` (no token or type), `?code=expired` (Supabase `otp_expired`)
  or `?code=invalid`.
- On success, and also when the email already exists, `signUp` sets the cookie and calls
  `redirect("/sign-up/check-email")` (no account enumeration). If an existing account is still
  unconfirmed, its confirmation email is re-sent.
- The email is kept in the httpOnly cookie `tc_signup_email` (`SIGNUP_EMAIL_COOKIE`, 30 minutes,
  secure in production, SameSite=Lax), never in the URL.

## Result contract

Defined in `src/lib/auth/contract.ts`, shared with the frontend.

```ts
type AuthFailure = {
  ok: false;
  code: AuthErrorCode;
  retryAfter?: number;                  // seconds, when rate_limited
  fieldErrors?: Record<string, string>; // when invalid_input; keys are form field names
};

type AuthErrorCode =
  | "captcha_failed"
  | "rate_limited"
  | "invalid_input"
  | "email_not_confirmed"   // sign-in
  | "invalid_credentials"   // sign-in
  | "server_error";

// signUp(formData): Promise<AuthFailure>   (success redirects)
// resendConfirmation(formData): Promise<{ ok: true } | { ok: false; code: "rate_limited" | "captcha_failed"; retryAfter?: number }>
// signInWithPassword({ email, password }): Promise<{ ok: true; redirectTo: string } | AuthFailure>
```

`invalid_input.fieldErrors` keys on sign-up: `role`, `firstName`, `lastName`, `specialty`,
`clinicName`, `contactName`, `email`, `password`.

There is intentionally no "email taken" code.

`resendConfirmation()` reads `email` from the form when present, otherwise from the cookie.
It returns `{ ok: true }`, `{ ok: false, code: "rate_limited", retryAfter }` when limited, or
`{ ok: false, code: "captcha_failed" }`. None of these reveal whether the account exists.

## Rate limits (fixed windows)

| Action | Per IP | Per email |
|--------|--------|-----------|
| Sign-up | 5 / 15 min | 3 / hour |
| Sign-in | 20 / 15 min | 8 / 15 min |
| Resend confirmation | 5 / 15 min | 1 / 60 s |

Default store is the app Postgres database, table `rate_limits` (migration `1_rate_limits`).
Keys are sha256 hashes, so no raw IPs or emails are stored. `RATE_LIMIT_STORE=memory` uses a
per-instance in-memory store (local dev only). If the store errors in production (for example the
migration is missing), requests are denied (fail closed). Outside production they are allowed.

## Environment variables (new)

| Name | Where | Purpose |
|------|-------|---------|
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Browser | Turnstile widget site key (frontend) |
| `TURNSTILE_SECRET_KEY` | Server | Turnstile server-side verification. If unset: skipped in dev, sign-up/resend denied in production |
| `RATE_LIMIT_STORE` | Server | Optional. Unset or `db` = Postgres (default); `memory` = in-memory; `off` = disabled (denied in production) |

Existing vars still required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_SITE_URL`.

No Upstash account or keys are needed.

## Supabase dashboard changes (blocked on Supabase access)

1. Authentication -> Providers -> Email: make sure **Confirm email** is enabled.
2. Authentication -> Email Templates -> **Confirm signup**: set the link to

   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirm your email</a>
   ```

3. Authentication -> URL Configuration: Site URL must be the production URL
   (`https://www.tempchair.com` or `https://tempchair.com`, whichever is canonical).
4. Check the built-in email rate limit (Authentication -> Rate Limits). For production volume,
   configure custom SMTP.
5. Existing users created before this change are already confirmed and are unaffected.

## Deploy order

See the PR description. In short: backup -> baseline `0_init` -> `prisma migrate deploy`
(`1_rate_limits`, `2_test_flags`) -> env vars and Supabase template -> deploy -> purge demo accounts.

### Confirm before admin (approved by Jody, Dec 16, 2026)

Admin requires a confirmed Supabase auth email (`email_confirmed_at`), in addition to `ADMIN_EMAILS`
or `app_metadata.isAdmin`. Unknown confirmation status means not admin. See `docs/security-notes.md`.

## Admin email

Decision (Jody, Dec 16, 2026): the admin account is `jody@tempchair.com`. Set
`ADMIN_EMAILS=jody@tempchair.com` in Vercel Production (comma-separated list, matched
case-insensitively, confirmed emails only). The value lives in env, not in code.

## Accepted risk (approved by Jody, Dec 16, 2026)

`effect` advisory GHSA-7589-6fvf-x4pw (via the Prisma CLI only) is accepted; see `docs/security-notes.md`.

## Leaked-password check (approved by Jody, Dec 16, 2026)

New error code for Frontend, added to `AuthErrorCode` in `src/lib/auth/contract.ts`:

| Code | Where | Meaning | Message |
|------|-------|---------|---------|
| `password_pwned` | sign-up (`signUp`), password change and reset (`updatePassword`) | The new password appears in a known data breach | "This password has appeared in a data breach. Please choose a different one." |

`updatePassword({ password })` returns `{ ok: true }` or `AuthFailure`
(`invalid_input` with `fieldErrors.password`, `password_pwned`, `rate_limited`, `server_error`).
The dashboard change-password card, `/reset-password` and the sign-up page already show the message.
See `docs/security-notes.md`.
