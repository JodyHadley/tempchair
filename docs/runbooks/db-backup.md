# Runbook: production database backup (Supabase Postgres)

Status: written in Phase 1. **Not executed.** Blocked until Supabase credentials are available.

Run this **before** any production database change: the Prisma baseline
(`docs/runbooks/prisma-baseline.md`), later migrations, or the demo-account purge
(`docs/runbooks/demo-accounts.md`).

## What to back up

- The `public` schema: all application tables managed by Prisma.
- The `auth` schema: Supabase Auth users (`auth.users`, `auth.identities`, ...). The demo
  accounts live here as well as in the app tables, so a purge rollback needs both.
- Supabase Storage objects are not in pg_dump output. If credential files in Storage matter,
  back up the bucket separately from the Supabase dashboard or Storage API.

Supabase also keeps its own daily backups (and PITR on paid plans). Treat those as a second
line of defence, not a replacement for a dump taken right before a change.

## 1. Get the connection string

Supabase dashboard -> Project -> Connect -> **Direct connection** (host `db.<project-ref>.supabase.co`,
port 5432). If the direct host is IPv6-only from where you run, use the **Session pooler**
(port 5432). Do not use the transaction pooler (port 6543) for pg_dump.

Keep the URL in an environment variable in your shell. Never paste it into the repo, a PR, or chat.

```bash
export SUPABASE_DB_URL='postgresql://postgres.<ref>:<password>@<host>:5432/postgres'
```

## 2. Dump

Use a pg_dump version equal to or newer than the server's Postgres major version.

```bash
mkdir -p ~/tempchair-backups && chmod 700 ~/tempchair-backups
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
pg_dump "$SUPABASE_DB_URL" \
  --format=custom \
  --schema=public --schema=auth \
  --no-owner \
  --file ~/tempchair-backups/tempchair-$STAMP.dump
```

Also take a plain-SQL copy of the schema for easy diffing:

```bash
pg_dump "$SUPABASE_DB_URL" --schema-only --schema=public --schema=auth \
  --file ~/tempchair-backups/tempchair-$STAMP.schema.sql
```

Verify the dump is readable and lists the expected tables:

```bash
pg_restore --list ~/tempchair-backups/tempchair-$STAMP.dump | grep "TABLE DATA"
```

## 3. Where to store it

- The dump contains personal data (names, emails, credential records) and password hashes.
  Treat it as sensitive.
- Store it **outside the repository** (for example `~/tempchair-backups/`), with `chmod 600`.
- Keep an encrypted copy somewhere durable that Jody controls (for example an encrypted
  archive in his own cloud storage). Do not upload it to a public location or attach it to GitHub.
- Record the file name, UTC timestamp, size and sha256 in the change log for the operation:

```bash
sha256sum ~/tempchair-backups/tempchair-$STAMP.dump
```

- Delete backups older than the agreed retention once they are no longer needed.

## 4. Restore test (required before relying on the backup)

Restore into a **local, disposable** Postgres, never into production or another Supabase project.

```bash
createdb tempchair_restore_test
psql tempchair_restore_test -c 'CREATE SCHEMA IF NOT EXISTS auth;'
pg_restore --dbname tempchair_restore_test --no-owner --no-privileges \
  ~/tempchair-backups/tempchair-$STAMP.dump 2> restore-test.log
```

Some errors about Supabase roles (`supabase_admin`, `authenticated`, ...) or extensions are
expected on a plain local Postgres. Check that the data is there:

```bash
psql tempchair_restore_test -c 'SELECT count(*) FROM public.worker_profiles;'
psql tempchair_restore_test -c 'SELECT count(*) FROM public.clinic_profiles;'
psql tempchair_restore_test -c 'SELECT count(*) FROM auth.users;'
```

Compare the counts with production (read-only `SELECT count(*)`). Then drop the test database:

```bash
dropdb tempchair_restore_test
```

## 5. Restoring production (only if a change must be rolled back)

Restoring production is destructive and needs Jody's explicit approval. Prefer restoring into a
new database or Supabase branch, verifying it, and then switching, rather than overwriting in place.
