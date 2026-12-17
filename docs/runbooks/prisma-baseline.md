# Runbook: baseline Prisma migrations (`0_init`)

Status: prepared in Phase 1. **Not applied anywhere yet.** Requires Supabase/Postgres access.

## Background

The production schema was created outside Prisma Migrate (via `db push` or SQL), and
`prisma/migrations/` did not exist. `prisma/migrations/0_init/migration.sql` is the
baseline generated from `prisma/schema.prisma` with Prisma 7.8.0:

```bash
npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script \
  -o prisma/migrations/0_init/migration.sql
```

`prisma.config.ts` points migrations at `prisma/migrations` and uses `DIRECT_URL`
(falling back to `DATABASE_URL`).

Baselining records `0_init` as already applied **without running its SQL**, so the
production schema is not changed. After that, future schema changes ship as normal
migrations applied with `prisma migrate deploy`.

## Prerequisites (in order)

1. **Take a backup first.** Follow `docs/runbooks/db-backup.md` and complete its
   restore test. Do not continue without a verified backup.
2. Have `DIRECT_URL` for the production database available in your shell only
   (never commit it). Use the direct connection (port 5432), not the transaction pooler.
3. Check out the commit that contains `0_init` and run `npm ci`.

## Steps

```bash
# 1. Confirm the live database matches schema.prisma. Empty output = no drift.
npx prisma migrate diff \
  --from-config-datasource \
  --to-schema prisma/schema.prisma \
  --script
```

- If the diff is **empty**, continue to step 2.
- If the diff is **not empty**, STOP. Production has drifted from `schema.prisma`
  (extra/missing columns, indexes, defaults). Do not resolve. Save the diff, review it,
  and decide whether to update `schema.prisma` and regenerate `0_init` before baselining.

```bash
# 2. Mark the baseline as applied (records a row in _prisma_migrations; runs no DDL).
npx prisma migrate resolve --applied 0_init

# 3. Verify.
npx prisma migrate status
```

`migrate status` should report that the database schema is up to date.

## Notes

- Supabase-managed schemas (`auth`, `storage`, etc.) are not part of `schema.prisma` and are not touched.
- If `resolve` is run by mistake, the only effect is a row in `_prisma_migrations`; delete that row to undo. No application data changes.
- Later migrations (for example the Phase 1 rate-limit table) are applied with
  `npx prisma migrate deploy` after this baseline.
