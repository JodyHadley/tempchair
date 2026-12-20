-- Admin-controlled platform feature flags for Messages, Reviews, Credentials,
-- and Unclaimed offices. Idempotent: safe to run more than once.
-- Apply on Supabase (SQL editor or apply_migration). Does not touch auth schemas.
--
-- Defaults are true so existing product behavior stays on until an admin turns
-- a feature off. The app (Prisma) reads this table with the database owner /
-- service role. anon and authenticated have no policies and no grants.

CREATE TABLE IF NOT EXISTS "feature_flags" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("key")
);

INSERT INTO "feature_flags" ("key", "enabled")
VALUES
  ('messages', true),
  ('reviews', true),
  ('credentials', true),
  ('unclaimed_offices', true)
ON CONFLICT ("key") DO NOTHING;

ALTER TABLE "feature_flags" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "feature_flags" FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE "feature_flags" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE "feature_flags" FROM authenticated';
  END IF;
END $$;
