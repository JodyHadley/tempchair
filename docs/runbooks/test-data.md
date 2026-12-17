# Runbook: test data (create, hand over, remove at go-live)

Status: migration 2_test_flags is applied to production and the demo accounts are purged (Dec 16, 2026).
**Test data was created on production Dec 16, 2026 (about 9:25 PM MT)**: 10 auth users (5 workers, 4 clinics,
1 admin), 11 jobs, 12 applications, 6 messages, 5 reviews, 5 credentials. The box cannot open raw Postgres
connections, so it used --sql-out: auth users via the admin API, app rows as one BEGIN..COMMIT SQL file run
through the Supabase MCP. The logins CSV is on the Backend box (mode 600) and is not in git.

## Decisions (Jody, Dec 16, 2026)

- Delete all 6 existing demo accounts (`docs/runbooks/demo-accounts.md`).
- Create a fresh set of test accounts with realistic fake data that he can log in to and explore,
  each marked so it can be removed cleanly at go-live.
- No shared password. Passwords never go in git, the seed file, the sign-in page, logs or chat.
- Admin email: `jody@tempchair.com` (set in the production `ADMIN_EMAILS` env var, not in code).

## What gets created

`scripts/test-data/create.ts` (never `prisma/seed.ts`) creates:

| Kind | Count | Logins |
|------|-------|--------|
| Workers (hygienists, assistants, a dentist) | 5 | yes |
| Claimed clinics (one premium) | 4 | yes |
| Admin | 1 | yes |
| Job postings / shifts (open, filled, completed, cancelled) | 11 | |
| Applications (pending, accepted, rejected) | 12 | |
| Messages | 6 | |
| Reviews (public and private) | 5 | |
| Credentials (no files) | 5 | |

The test admin is `admin@tempchair.test` with `app_metadata.isAdmin = true`. `app_metadata` can only
be set with the service-role key, and `ADMIN_EMAILS` is not changed. It has no profile row; the purge
finds it by its reserved-domain email.

## How rows are marked

1. **Reserved email domain `@tempchair.test`.** RFC 2606 / RFC 6761 reserve the `.test` TLD, so it is
   never delegated and can never be a real inbox. Supabase Auth (GoTrue) accepts it: the original
   demo accounts used `@test.com`, created through the same admin API.
2. **`is_test boolean NOT NULL DEFAULT false`** on `worker_profiles`, `clinic_profiles`, `job_postings`,
   `applications`, `messages`, `reviews` and `credentials` (migration `2_test_flags`). Only the create
   script sets it to `true`. Sign-up and every other app path leave the default `false`
   (covered by `tests/test-data.test.ts`).

Auth users are created pre-confirmed through the service-role admin API, because test inboxes
cannot receive mail. Each gets its own 24-character random password.

## Passwords and the logins file

- The script writes `email,role,password` to a CSV outside the repository, mode `600`, in a
  directory created with mode `700`. Default:
  `/workspace/tempchair-test-logins/test-logins-<timestamp>.csv` (override with `--out`).
  It refuses a path inside the repository.
- It prints only counts and the file path, never a password.
- Hand the file to Jody by putting it in his vault or telling him the box path. Do not paste
  passwords into chat.
- If creation fails partway, the auth users it created are removed and the logins file is deleted.

## Order of operations

1. **Backup.** Take and verify a production backup: `docs/runbooks/db-backup.md`.
2. **Migrate.** Baseline `0_init` if not done (`docs/runbooks/prisma-baseline.md`), then
   `prisma migrate deploy` to apply `1_rate_limits` and `2_test_flags`.
3. **Purge the demo accounts.** Dry run, review, then apply (`docs/runbooks/demo-accounts.md`):

```bash
npx tsx scripts/purge-demo-accounts.ts
npx tsx scripts/purge-demo-accounts.ts --apply --confirm PURGE-DEMO-ACCOUNTS --backup-file <dump>
```

4. **Create test data.** Optional preview, then create (or, without a direct DB connection, use
   `--sql-out <file outside repo>` and run that file through a SQL API after checking no test rows exist):

```bash
npx tsx scripts/test-data/create.ts --dry-run
npx tsx scripts/test-data/create.ts
```

   The script refuses to run if any test data already exists (any `is_test` row, or any
   `@tempchair.test` profile or auth user). To recreate, purge test data first (step 6).
5. **Hand the logins file to Jody** (vault or box path only).
6. **Go-live cleanup, one command** (after a fresh backup). Preview first:

```bash
npx tsx scripts/purge-demo-accounts.ts --test-data
npx tsx scripts/purge-demo-accounts.ts --test-data --apply --confirm PURGE-TEST-DATA --backup-file <dump>
```

   In one transaction it deletes every `is_test = true` row, every profile whose email or linked
   auth user's email is on `@tempchair.test`, and everything tied to them: jobs of test clinics,
   applications by test workers or on deleted jobs, their messages, reviews on deleted jobs or
   written by / about test profiles, and credentials of test workers. It then deletes every
   `@tempchair.test` auth user (including the test admin), in the same transaction when the
   connection can write `auth.users`, otherwise through the admin API right after commit.
   Real users' applications, messages or reviews on test jobs are deleted with those jobs; the
   preview counts them. Afterwards, delete the logins file.

## Required access

- `DIRECT_URL` (preferred) or `DATABASE_URL`: production Postgres.
- `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: to create auth users, and to delete
  them when the database connection cannot write `auth.users`.
