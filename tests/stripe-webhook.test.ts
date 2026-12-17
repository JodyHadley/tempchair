import { test } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { verifyStripeWebhook } from "@/lib/stripe/verify-webhook";

const stripe = new Stripe("sk_test_dummy");
const secret = "whsec_test_secret";
const payload = JSON.stringify({ id: "evt_1", object: "event", type: "checkout.session.completed", data: { object: {} } });
const construct = (p: string, s: string, k: string) => stripe.webhooks.constructEvent(p, s, k);

test("missing signature is rejected with 400 and constructEvent is not called", () => {
  let called = false;
  const r = verifyStripeWebhook(payload, null, secret, (...args) => { called = true; return construct(...args); });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.status, 400);
  assert.equal(called, false);
});

test("missing secret is rejected with 400", () => {
  const r = verifyStripeWebhook(payload, "t=1,v1=abc", undefined, construct);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.status, 400);
});

test("unsigned JSON body is never accepted", () => {
  const r = verifyStripeWebhook(payload, null, undefined, construct);
  assert.equal(r.ok, false);
});

test("forged signature is rejected with 400", () => {
  const r = verifyStripeWebhook(payload, "t=123,v1=deadbeef", secret, construct);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.status, 400);
});

test("valid signature is accepted", () => {
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const r = verifyStripeWebhook(payload, header, secret, construct);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.event.type, "checkout.session.completed");
});

test("tampered body with a valid signature for the original is rejected", () => {
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const tampered = payload.replace("evt_1", "evt_2");
  const r = verifyStripeWebhook(tampered, header, secret, construct);
  assert.equal(r.ok, false);
});
