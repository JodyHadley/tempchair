import "server-only";

import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import {
  MemoryRateLimitStore,
  checkLimit,
  type RateLimitResult,
  type RateLimitRule,
  type RateLimitStore,
} from "./rate-limit-core";

export { RULES } from "./rate-limit-core";
export type { RateLimitResult } from "./rate-limit-core";

/**
 * Postgres store using the existing Prisma connection. Atomic upsert per fixed window.
 * Requires migration 1_rate_limits.
 */
class DbRateLimitStore implements RateLimitStore {
  async hit(key: string, windowStart: Date): Promise<number> {
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "rate_limits" ("key", "window_start", "count")
      VALUES (${key}, ${windowStart}, 1)
      ON CONFLICT ("key", "window_start")
      DO UPDATE SET "count" = "rate_limits"."count" + 1
      RETURNING "count"`;
    // Opportunistic cleanup of windows older than 2 days.
    if (Math.random() < 0.01) {
      await prisma.$executeRaw`DELETE FROM "rate_limits" WHERE "window_start" < now() - interval '2 days'`;
    }
    return Number(rows[0]?.count ?? 1);
  }
}

const globalStore = globalThis as unknown as { __tcMemoryRateLimit?: MemoryRateLimitStore };

function isProd(): boolean {
  return process.env.NODE_ENV === "production";
}

function getStore(): RateLimitStore | null {
  const configured = (process.env.RATE_LIMIT_STORE ?? "").trim().toLowerCase();
  if (configured === "memory") {
    globalStore.__tcMemoryRateLimit ??= new MemoryRateLimitStore();
    return globalStore.__tcMemoryRateLimit;
  }
  if (configured === "off") return null;
  // Default: database.
  return new DbRateLimitStore();
}

/**
 * Apply one rule. Fails closed in production if the store errors (e.g. migration missing);
 * fails open outside production so local dev keeps working.
 */
export async function limit(rule: RateLimitRule, value: string): Promise<RateLimitResult> {
  const store = getStore();
  if (!store) {
    if (isProd()) {
      console.error("Rate limiting is disabled (RATE_LIMIT_STORE=off) in production; denying.");
      return { allowed: false, retryAfter: 60 };
    }
    return { allowed: true };
  }
  try {
    return await checkLimit(store, rule, value);
  } catch (err) {
    console.error("Rate limit store error for " + rule.scope + ":", err instanceof Error ? err.message : err);
    return isProd() ? { allowed: false, retryAfter: 60 } : { allowed: true };
  }
}

/** Apply several rules; returns the first denial (largest retryAfter among denials). */
export async function limitAll(
  checks: { rule: RateLimitRule; value: string }[],
): Promise<RateLimitResult> {
  let retryAfter = 0;
  for (const c of checks) {
    const r = await limit(c.rule, c.value);
    if (!r.allowed) retryAfter = Math.max(retryAfter, r.retryAfter);
  }
  return retryAfter > 0 ? { allowed: false, retryAfter } : { allowed: true };
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for / x-real-ip). */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return h.get("x-real-ip")?.trim() || "unknown";
}
