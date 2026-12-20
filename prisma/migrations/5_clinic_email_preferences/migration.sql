-- Email preferences for claimed dental clinics. Idempotent: safe to run more than once.
-- Apply on Supabase (SQL editor or apply_migration). Does not touch auth schemas.
--
-- Existing claimed clinics stay opted out (boolean default is false). Each existing
-- claimed clinic receives a unique unsubscribeToken. Unclaimed directory-only clinics
-- are left without a token and are never included in email audiences.

ALTER TABLE "clinic_profiles" ADD COLUMN IF NOT EXISTS "marketingOptIn" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "clinic_profiles" ADD COLUMN IF NOT EXISTS "marketingOptInAt" TIMESTAMP(3);
ALTER TABLE "clinic_profiles" ADD COLUMN IF NOT EXISTS "unsubscribedAt" TIMESTAMP(3);

ALTER TABLE "clinic_profiles" ADD COLUMN IF NOT EXISTS "unsubscribeToken" TEXT;

UPDATE "clinic_profiles"
SET "unsubscribeToken" = gen_random_uuid()::text
WHERE "claimed" = true
  AND ("unsubscribeToken" IS NULL OR btrim("unsubscribeToken") = '');

CREATE UNIQUE INDEX IF NOT EXISTS "clinic_profiles_unsubscribeToken_key"
  ON "clinic_profiles"("unsubscribeToken");
