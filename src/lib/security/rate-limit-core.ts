import { createHash } from "node:crypto";

export type RateLimitRule = {
  /** Distinct name, e.g. "signup:ip". */
  scope: string;
  limit: number;
  windowSeconds: number;
};

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfter: number };

export interface RateLimitStore {
  /** Increment the counter for key in the fixed window starting at windowStart; return the new count. */
  hit(key: string, windowStart: Date): Promise<number>;
}

export function hashKey(scope: string, value: string): string {
  return createHash("sha256").update(scope + ":" + value).digest("hex");
}

export function windowStartFor(now: number, windowSeconds: number): Date {
  const ms = windowSeconds * 1000;
  return new Date(Math.floor(now / ms) * ms);
}

export async function checkLimit(
  store: RateLimitStore,
  rule: RateLimitRule,
  value: string,
  now: number = Date.now(),
): Promise<RateLimitResult> {
  const windowStart = windowStartFor(now, rule.windowSeconds);
  const count = await store.hit(hashKey(rule.scope, value.trim().toLowerCase()), windowStart);
  if (count <= rule.limit) return { allowed: true };
  const retryAfter = Math.max(
    1,
    Math.ceil((windowStart.getTime() + rule.windowSeconds * 1000 - now) / 1000),
  );
  return { allowed: false, retryAfter };
}

/** In-memory fixed-window store. Per instance only; for local dev and tests. */
export class MemoryRateLimitStore implements RateLimitStore {
  private counts = new Map<string, number>();
  async hit(key: string, windowStart: Date): Promise<number> {
    const k = key + ":" + windowStart.getTime();
    const next = (this.counts.get(k) ?? 0) + 1;
    this.counts.set(k, next);
    if (this.counts.size > 10_000) {
      for (const existing of this.counts.keys()) {
        const ts = Number(existing.slice(existing.lastIndexOf(":") + 1));
        if (ts < windowStart.getTime() - 86_400_000) this.counts.delete(existing);
      }
    }
    return next;
  }
}

export const RULES = {
  signupIp: { scope: "signup:ip", limit: 5, windowSeconds: 15 * 60 },
  signupEmail: { scope: "signup:email", limit: 3, windowSeconds: 60 * 60 },
  loginIp: { scope: "login:ip", limit: 20, windowSeconds: 15 * 60 },
  loginEmail: { scope: "login:email", limit: 8, windowSeconds: 15 * 60 },
  resendIp: { scope: "resend:ip", limit: 5, windowSeconds: 15 * 60 },
  resendEmail: { scope: "resend:email", limit: 1, windowSeconds: 60 },
  contactIp: { scope: "contact:ip", limit: 5, windowSeconds: 15 * 60 },
  contactEmail: { scope: "contact:email", limit: 3, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;
