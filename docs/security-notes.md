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
