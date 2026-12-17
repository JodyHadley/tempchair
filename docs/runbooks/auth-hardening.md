# Runbook: sign-up email verification, CAPTCHA and rate limiting (Phase 1)

## What changed

- Sign-up no longer auto-confirms. Accounts are created with `email_confirm: false`, and Supabase
  sends its **Confirm signup** email. Until the email is confirmed, sign-in fails with
  `email_not_confirmed`.
- `signUpWithEmail(formData)` and `resendConfirmation(formData)` verify a Cloudflare Turnstile
  token from the FormData field `cf-turnstile-response`.
- Sign-in now goes through the server action `signInWithPassword(formData)` so rate limits apply.
- `GET /auth/confirm?token_hash=...&type=email` verifies the link with `verifyOtp`, signs out any
  session it created, and redirects to `/sign-in?verified=1`. On failure it redirects to
  `/auth/confirm/error`.
- After sign-up the browser goes to `/sign-up/check-email`. The email is kept in the short-lived
  httpOnly cookie `tc_pending_email` (1 hour), never in the URL.
- A sign-up for an email that already exists returns `{ ok: true }` and goes to the same
  check-email page (no account enumeration). If that account is still unconfirmed, its
  confirmation email is re-sent.

## Result contract

```ts
type AuthActionResult =
  | { ok: true; redirectTo?: string }
  | { ok: false; code: AuthErrorCode; retryAfter?: number };

type AuthErrorCode =
  | "captcha_failed"
  | "rate_limited"        // retryAfter: seconds
  | "invalid_input"
  | "invalid_credentials" // sign-in
  | "email_not_confirmed" // sign-in
  | "server_error";
```

There is intentionally no "email taken" code.

`resendConfirmation()` returns `{ ok: true }` in all cases except a failed CAPTCHA
(`captcha_failed`). When rate-limited it silently does not send.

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
(`1_rate_limits`) -> env vars and Supabase template -> deploy -> purge demo accounts.
