import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import type { User } from "@supabase/supabase-js";
import { toSessionUser } from "@/lib/auth/resolve-session";

function user(meta: Record<string, unknown>, extra: Partial<User> = {}): User {
  return {
    id: "auth-attacker",
    aud: "authenticated",
    created_at: new Date().toISOString(),
    email: "attacker@example.com",
    email_confirmed_at: new Date().toISOString(),
    app_metadata: {},
    user_metadata: meta,
    ...extra,
  } as User;
}

const original = process.env.ADMIN_EMAILS;
afterEach(() => {
  if (original === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = original;
});

test("forged user_metadata.profileId does not override the Prisma worker profile", () => {
  delete process.env.ADMIN_EMAILS;
  const s = toSessionUser(
    user({ role: "worker", profileId: "victim-worker-id" }),
    { worker: { id: "own-worker-id", firstName: "A", lastName: "B" }, clinic: null },
  );
  assert.equal(s.role, "worker");
  assert.equal(s.profileId, "own-worker-id");
});

test("forged user_metadata.role cannot switch a worker to clinic", () => {
  delete process.env.ADMIN_EMAILS;
  const s = toSessionUser(
    user({ role: "clinic", profileId: "victim-clinic-id" }),
    { worker: { id: "own-worker-id", firstName: "A", lastName: "B" }, clinic: null },
  );
  assert.equal(s.role, "worker");
  assert.equal(s.profileId, "own-worker-id");
});

test("user with no Prisma profile gets no role even if metadata claims one", () => {
  delete process.env.ADMIN_EMAILS;
  const s = toSessionUser(user({ role: "clinic", profileId: "victim-clinic-id" }), { worker: null, clinic: null });
  assert.equal(s.role, null);
  assert.equal(s.profileId, null);
});

test("clinic profile resolves from Prisma", () => {
  delete process.env.ADMIN_EMAILS;
  const s = toSessionUser(user({ role: "worker", profileId: "x" }), { worker: null, clinic: { id: "own-clinic", name: "Clinic" } });
  assert.equal(s.role, "clinic");
  assert.equal(s.profileId, "own-clinic");
});

test("user_metadata.isAdmin does not grant admin", () => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  const s = toSessionUser(user({ isAdmin: true }), { worker: null, clinic: null });
  assert.equal(s.isAdmin, false);
});

test("ADMIN_EMAILS grants admin", () => {
  process.env.ADMIN_EMAILS = "attacker@example.com";
  const s = toSessionUser(user({}), { worker: null, clinic: null });
  assert.equal(s.isAdmin, true);
  assert.equal(s.role, "admin");
});
