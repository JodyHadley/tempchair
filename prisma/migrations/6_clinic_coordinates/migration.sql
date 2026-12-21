-- Nullable WGS84 coordinates for clinic Map / Street View. Idempotent: safe to run more than once.
-- Apply on Supabase (SQL editor or apply_migration). Does not touch auth schemas.
--
-- Existing clinic_profiles rows stay NULL until coordinates are backfilled.
-- Street View on /clinics/[id] lights up once latitude and longitude are set.

ALTER TABLE "clinic_profiles" ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION;
ALTER TABLE "clinic_profiles" ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;
