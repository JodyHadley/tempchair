# Runbook: demo accounts in production

Status: script prepared in Phase 1. **Nothing has been run against production.** Blocked on
Supabase credentials and on Jody's purge-vs-rotate decision.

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
history, so removing it from the current files does not undo the exposure. These accounts must be
purged or have their passwords rotated regardless.

## Never re-run the seed

`prisma/seed.ts` starts with `deleteMany` on reviews, applications, jobs, workers and clinics.
Running it on production wipes all workers and clinics, including real ones. Do not run it.

## Recommendation: purge

Purge rather than rotate:

- The accounts are demo data; nothing depends on keeping them once development is done.
- Rotation leaves fake clinics, jobs, applications and reviews visible to real users, and leaves
  6 extra logins to keep track of.
- Rotation only helps if the new passwords are kept secret and the demo panel is removed.

Rotate instead only if Jody still needs working demo logins for testing. In that case set a long
random password per account in the Supabase dashboard (Authentication -> Users), store them in a
password manager, and remove the demo panel from `/sign-in`.

## Purge procedure

1. Take and verify a backup: `docs/runbooks/db-backup.md`.
2. Make sure the demo panel is gone from `/sign-in` (Frontend is removing it) and that
   `docs/TEST-ACCOUNTS.md` no longer lists a password.
3. Dry run (default). Set `DIRECT_URL`, and optionally the Supabase admin env vars to also list auth users:

```bash
npx tsx scripts/purge-demo-accounts.ts
```

   Review the counts. Pay attention to "real workers' applications to demo clinic jobs": those
   applications and their messages are deleted along with the demo jobs.

4. Execute, only after Jody approves:

```bash
npx tsx scripts/purge-demo-accounts.ts --execute --confirm PURGE-DEMO-ACCOUNTS \
  --backup-file ~/tempchair-backups/<dump-file>
```

   The script deletes, in one transaction and in FK-safe order: messages -> reviews -> applications ->
   credentials -> job_postings -> worker_profiles -> clinic_profiles, matching only the six exact
   emails (case-insensitive). It then deletes the matching Supabase Auth users via the admin API.
   If the auth deletion fails partway, fix the cause and re-run; the database part is idempotent.

5. Dry run again and confirm zero matches. Check Supabase dashboard -> Authentication -> Users.
6. Unclaimed directory clinics from the seed (`b0000000-...0004` onward) are not demo logins and are
   left alone.
