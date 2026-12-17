import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyTurnstileToken } from "@/lib/security/turnstile-core";

function fakeFetch(success: boolean, status = 200): typeof fetch {
  return (async () =>
    new Response(JSON.stringify({ success }), { status, headers: { "content-type": "application/json" } })) as typeof fetch;
}

test("no secret: skipped in dev, fails closed in production", async () => {
  assert.equal(await verifyTurnstileToken("t", { secret: undefined, isProduction: false }), "skipped");
  assert.equal(await verifyTurnstileToken("t", { secret: "", isProduction: true }), "failed");
});

test("secret set but token missing: failed", async () => {
  assert.equal(await verifyTurnstileToken(null, { secret: "s", isProduction: false }), "failed");
  assert.equal(await verifyTurnstileToken("", { secret: "s", isProduction: true }), "failed");
});

test("Cloudflare success true: ok; false: failed", async () => {
  assert.equal(await verifyTurnstileToken("t", { secret: "s", isProduction: true, fetchImpl: fakeFetch(true) }), "ok");
  assert.equal(await verifyTurnstileToken("t", { secret: "s", isProduction: true, fetchImpl: fakeFetch(false) }), "failed");
});

test("Cloudflare HTTP error or network error: failed", async () => {
  assert.equal(await verifyTurnstileToken("t", { secret: "s", isProduction: true, fetchImpl: fakeFetch(true, 500) }), "failed");
  const boom = (async () => { throw new Error("network"); }) as typeof fetch;
  assert.equal(await verifyTurnstileToken("t", { secret: "s", isProduction: true, fetchImpl: boom }), "failed");
});
