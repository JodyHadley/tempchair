# Runbook: demo accounts in production

Status: **executed on production Dec 16, 2026 (about 9:20 PM MT), after a full JSON backup**, through the
Supabase MCP (one DO block in execute_sql, same selection as the script). Removed: 3 worker profiles,
3 clinic profiles, 10 job postings, 9 applications, 1 message, 8 reviews, 0 credentials, 6 auth users
(6 identities cascaded). No storage files existed. Directory clinics untouched. **Decision (Jody, Dec 16, 2026): delete all 6 existing demo accounts.**
They are replaced by new test data; see `docs/runbooks/test-data.md`.

## The accounts

`docs/TEST-ACCOUNTS.md` lists 6 demo logins created by `prisma/seed.ts`:

| Kind | Emails |
|------|--------|
| Workers | `sarah@test.com`, `michael@test.com`, `emily@test.com` |
| Claimed clinics | `boise@test.com`, `eagle@test.com`, `meridian@test.com` |

Each account exists in two places:

- **Supabase Auth** (`auth.users`): created by the seed with `admin.createUser`, `email_confirm: true`,
  and `user_metadata` holding `role`, `profileId`, `name`, `initials`.
- **App tables** (Prisma): `worker_profiles` (3 rows, seed IDs `a0000000-...0001..0003`) and
  `clinic_profiles` (3 rows, seed IDs `b0000000-...0001..0003`), linked by `auth_user_id` and email.
  The seed also created demo `job_postings` (`c0000000-...0001..0007`), `applications`
  (`d0000000-...0001..0008`) and `reviews` (`e0000000-...0001..0007`) tied to them. Real users may
  since have applied to, messaged about, or reviewed demo jobs/profiles.

**Exposure:** this repository is public, and the demo password was committed in
`docs/TEST-ACCOUNTS.md`, `prisma/seed.ts` and the `/sign-in` demo panel. Anyone can read it in git
history, so removing it from the current files does not undo the exposure.

## Never re-run the seed

`prisma/seed.ts` starts with `deleteMany` on reviews, applications, jobs, workers and clinics.
Running it on production wipes all workers and clinics, including real ones. Do not run it.

## Decision: purge

Jody decided on Dec 16, 2026 to delete all 6 demo accounts. Rotation is no longer an option.

## What the purge removes

Matching: a profile whose email is one of the six (case-insensitive), whose linked Supabase auth
user's email is one of the six, or whose ID is one of the six seed profile IDs. Then everything
tied to those profiles:

| Table | Removed when |
|-------|--------------|
| `clinic_profiles` / `worker_profiles` | matched as above |
| `job_postings` | posted by a matched clinic |
| `applications` | by a matched worker, or on a deleted job (includes real workers' applications to demo jobs) |
| `messages` | on a deleted application |
| `reviews` | on a deleted job, or written by / about a matched profile |
| `credentials` | of a matched worker (uploaded files in the `credentials` storage bucket are removed too) |
| `auth.users` | email is one of the six, or linked from a matched profile |

All foreign keys are `RESTRICT` except reviews -> profiles (`SET NULL`), so dependents go first.
Unclaimed directory clinics from the seed (`b0000000-...0004` onward) are not demo logins and are left alone.

## Purge procedure

1. Take and verify a backup: `docs/runbooks/db-backup.md`.
2. Dry run (default). Set `DIRECT_URL` (or `DATABASE_URL`), and the Supabase admin env vars if the
   connection cannot read `auth.users`:

```bash
npx tsx scripts/purge-demo-accounts.ts
```

   Review the counts, especially applications by profiles outside the purge set on jobs being deleted.

3. Apply:

```bash
npx tsx scripts/purge-demo-accounts.ts --apply --confirm PURGE-DEMO-ACCOUNTS \
  --backup-file ~/tempchair-backups/<dump-file>
```

   (`--execute` is still accepted as an alias of `--apply`.)

   The script deletes, in one transaction and in FK-safe order: messages -> reviews -> applications ->
   credentials -> job_postings -> worker_profiles -> clinic_profiles. If the connection can delete
   from `auth.users` (direct database URL as `postgres`), the auth users are deleted in the same
   transaction. Otherwise they are deleted right after commit through the admin API
   (`NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`); if that fails partway, fix the cause and
   re-run. The script refuses to apply if it can neither write `auth.users` nor use the admin API.

4. Dry run again and confirm zero matches. Check Supabase dashboard -> Authentication -> Users.
