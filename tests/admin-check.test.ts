import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import type { User } from "@supabase/supabase-js";
import { isAdminUser } from "@/lib/auth/admin";

function user(overrides: Partial<User> & { user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }): User {
  return {
    id: "u1",
    aud: "authenticated",
    created_at: new Date().toISOString(),
    app_metadata: {},
    user_metadata: {},
    email_confirmed_at: new Date().toISOString(),
    ...overrides,
  } as User;
}

const original = process.env.ADMIN_EMAILS;
afterEach(() => {
  if (original === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = original;
});

test("user_metadata.isAdmin never grants admin, even when ADMIN_EMAILS is unset", () => {
  delete process.env.ADMIN_EMAILS;
  assert.equal(isAdminUser(user({ email: "attacker@example.com", user_metadata: { isAdmin: true } })), false);
});

test("user_metadata.isAdmin never grants admin when ADMIN_EMAILS is set", () => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  assert.equal(isAdminUser(user({ email: "attacker@example.com", user_metadata: { isAdmin: true } })), false);
});

test("ADMIN_EMAILS match is case-insensitive and trims whitespace", () => {
  process.env.ADMIN_EMAILS = "  Owner@Example.com , other@example.com ";
  assert.equal(isAdminUser(user({ email: "OWNER@example.com" })), true);
  assert.equal(isAdminUser(user({ email: " other@example.com " })), true);
  assert.equal(isAdminUser(user({ email: "nobody@example.com" })), false);
});

test("unconfirmed email on the allowlist is not admin", () => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  assert.equal(isAdminUser(user({ email: "owner@example.com", email_confirmed_at: undefined })), false);
});

test("app_metadata.isAdmin grants admin when the email is confirmed", () => {
  delete process.env.ADMIN_EMAILS;
  assert.equal(isAdminUser(user({ email: "x@example.com", app_metadata: { isAdmin: true } })), true);
});

test("confirm-before-admin: app_metadata.isAdmin with an unconfirmed email is not admin", () => {
  delete process.env.ADMIN_EMAILS;
  assert.equal(isAdminUser(user({ email: "x@example.com", app_metadata: { isAdmin: true }, email_confirmed_at: undefined })), false);
});

test("confirm-before-admin: unknown confirmation status fails closed", () => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  for (const bad of [null, "", "   ", "not-a-date"]) {
    const confirmed = bad as unknown as string;
    assert.equal(isAdminUser(user({ email: "owner@example.com", email_confirmed_at: confirmed })), false, String(bad));
    assert.equal(
      isAdminUser(user({ email: "x@example.com", app_metadata: { isAdmin: true }, email_confirmed_at: confirmed })),
      false,
      String(bad),
    );
  }
});

test("a pre-confirmed test admin (app_metadata.isAdmin) qualifies", () => {
  delete process.env.ADMIN_EMAILS;
  assert.equal(
    isAdminUser(user({ email: "admin@tempchair.test", app_metadata: { isAdmin: true, is_test: true } })),
    true,
  );
});

test("empty email is not admin", () => {
  process.env.ADMIN_EMAILS = "owner@example.com,";
  assert.equal(isAdminUser(user({ email: undefined })), false);
});
