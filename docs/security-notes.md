# Security notes

## Decisions (approved by Jody, Dec 16, 2026)

### Confirm before admin

Approved. A user is admin only if their Supabase auth email is confirmed (`email_confirmed_at` is set),
**and** either their email is on `ADMIN_EMAILS` or `app_metadata.isAdmin` is true.
If the confirmation status is missing or unreadable, the check fails closed (not admin).
Implemented in `src/lib/auth/admin.ts` (`isAdminUser`, `hasConfirmedEmail`), with tests in
`tests/admin-check.test.ts`.

The test admin `admin@tempchair.test` was created pre-confirmed (`email_confirm: true`) and has
`app_metadata.isAdmin = true`, so it still qualifies. Verified read-only on Dec 16, 2026.

### Accepted risk: `effect` advisory GHSA-7589-6fvf-x4pw

Approved as an accepted risk.

- **Advisory:** GHSA-7589-6fvf-x4pw, high severity. `effect` <= 3.22.0 has a regular-expression denial of
  service in the regex compiled by `Schema.TemplateLiteral`.
- **How it gets in:** only through `prisma` -> `@prisma/config` -> `effect`. `prisma` is a dev/CLI tool used
  for migrations and client generation. It is not part of the code that handles requests, and the
  vulnerable code never processes user input.
- **Why not "fix" it:** `npm audit fix --force` would install `prisma@6.12.0`, a breaking downgrade from
  Prisma 7. Rejected.
- **Review again** when Prisma ships a release that pulls in a patched `effect`.

There is no CI audit step in this repository. If one is added, allowlist GHSA-7589-6fvf-x4pw
(for example with an audit allowlist tool) and reference this note.

### Leaked-password check (approved by Jody, Dec 16, 2026)

Supabase's built-in leaked-password protection needs the Pro plan, and the org is on Free, so the
check is done in TempChair's server code instead.

- `src/lib/auth/pwned.ts`: SHA-1 of the password is computed on the server, and only the first 5 hex
  characters are sent to `https://api.pwnedpasswords.com/range/` with `Add-Padding: true`. Timeout 2.5 s.
  A count of 1 or more means pwned. On timeout, network error, or non-200 it **fails open** (allows the
  password) and logs a warning without the password or hash.
- Called when a password is set:
  - sign-up (`signUp` in `src/lib/db/auth-actions.ts`)
  - password change (dashboard card) and password reset after recovery, both through the new server
    action `updatePassword` (`src/lib/auth/password-actions.ts`)
- New error code `password_pwned`. Message: "This password has appeared in a data breach. Please choose a
  different one." Server actions return it as `{ ok: false, code: "password_pwned" }`; it is a client
  input error, equivalent to HTTP 400.
- Bypass note: the check covers TempChair's own forms. A signed-in user (or someone holding a recovery
  session) could still call the Supabase Auth API directly with the public anon key and set a password
  without this check. Only Supabase's own setting (Pro plan) closes that path.
- Tests: `tests/pwned.test.ts` (fetch mocked).
