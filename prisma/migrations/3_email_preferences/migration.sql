-- Email preferences for dental professionals, plus a suppression list that
-- survives account deletion. Idempotent: safe to run more than once.
-- Apply on Supabase (SQL editor or apply_migration). Does not touch auth schemas.
--
-- Existing workers stay opted out (boolean defaults are false). Each existing
-- worker receives a unique unsubscribeToken. New signups set their own choices.

ALTER TABLE "worker_profiles" ADD COLUMN IF NOT EXISTS "jobAlertsOptIn" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "worker_profiles" ADD COLUMN IF NOT EXISTS "marketingOptIn" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "worker_profiles" ADD COLUMN IF NOT EXISTS "jobAlertsOptInAt" TIMESTAMP(3);
ALTER TABLE "worker_profiles" ADD COLUMN IF NOT EXISTS "marketingOptInAt" TIMESTAMP(3);
ALTER TABLE "worker_profiles" ADD COLUMN IF NOT EXISTS "unsubscribedAt" TIMESTAMP(3);

ALTER TABLE "worker_profiles" ADD COLUMN IF NOT EXISTS "unsubscribeToken" TEXT;

UPDATE "worker_profiles"
SET "unsubscribeToken" = gen_random_uuid()::text
WHERE "unsubscribeToken" IS NULL OR btrim("unsubscribeToken") = '';

ALTER TABLE "worker_profiles" ALTER COLUMN "unsubscribeToken" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "worker_profiles_unsubscribeToken_key"
  ON "worker_profiles"("unsubscribeToken");

CREATE TABLE IF NOT EXISTS "email_suppressions" (
    "email" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_suppressions_pkey" PRIMARY KEY ("email")
);

-- No policies: anon and authenticated are denied. The table owner and
-- Supabase service_role bypass RLS, which is how the app (Prisma) reads this table.
ALTER TABLE "email_suppressions" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "email_suppressions" FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE "email_suppressions" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE "email_suppressions" FROM authenticated';
  END IF;
END $$;
