-- Phase 1: DB-backed rate limiting for sign-up, sign-in and confirmation resend.
-- Keys are sha256 hashes of "scope:ip:<ip>" or "scope:email:<email>"; no raw IPs or emails are stored.

-- CreateTable
CREATE TABLE "rate_limits" (
    "key" TEXT NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key","window_start")
);

-- CreateIndex
CREATE INDEX "rate_limits_window_start_idx" ON "rate_limits"("window_start");
