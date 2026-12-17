import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryRateLimitStore, checkLimit, hashKey, RULES } from "@/lib/security/rate-limit-core";

test("allows up to the limit, then blocks with retryAfter within the window", async () => {
  const store = new MemoryRateLimitStore();
  const rule = { scope: "t", limit: 2, windowSeconds: 60 };
  const now = 1_000_000_000_000;
  assert.deepEqual(await checkLimit(store, rule, "a", now), { allowed: true });
  assert.deepEqual(await checkLimit(store, rule, "a", now + 1000), { allowed: true });
  const third = await checkLimit(store, rule, "a", now + 2000);
  assert.equal(third.allowed, false);
  if (!third.allowed) assert.ok(third.retryAfter > 0 && third.retryAfter <= 60);
});

test("separate values and new windows are counted independently", async () => {
  const store = new MemoryRateLimitStore();
  const rule = { scope: "t", limit: 1, windowSeconds: 60 };
  const now = 1_000_000_000_000;
  await checkLimit(store, rule, "a", now);
  assert.equal((await checkLimit(store, rule, "b", now)).allowed, true);
  assert.equal((await checkLimit(store, rule, "A ", now)).allowed, false); // case/space-insensitive
  assert.equal((await checkLimit(store, rule, "a", now + 61_000)).allowed, true);
});

test("resend is limited to 1 per 60s per email", async () => {
  const store = new MemoryRateLimitStore();
  const now = 1_000_000_000_000;
  assert.equal((await checkLimit(store, RULES.resendEmail, "x@example.com", now)).allowed, true);
  assert.equal((await checkLimit(store, RULES.resendEmail, "x@example.com", now + 5000)).allowed, false);
  assert.equal((await checkLimit(store, RULES.resendEmail, "x@example.com", now + 61_000)).allowed, true);
});

test("keys are hashed, not raw", () => {
  const k = hashKey("signup:email", "person@example.com");
  assert.match(k, /^[0-9a-f]{64}$/);
  assert.ok(!k.includes("person"));
});
