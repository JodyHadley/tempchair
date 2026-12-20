import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_FLAG_KEYS,
  FEATURE_FLAG_LABELS,
  disabledFeatureMessage,
  evaluateFeatureFlagToggle,
  isFeatureFlagKey,
  normalizeFeatureFlags,
} from "@/lib/feature-flags/keys";

const root = path.join(import.meta.dirname, "..");

test("the four admin feature flags default to on", () => {
  assert.deepEqual(FEATURE_FLAG_KEYS, [
    "messages",
    "reviews",
    "credentials",
    "unclaimed_offices",
  ]);
  for (const key of FEATURE_FLAG_KEYS) {
    assert.equal(DEFAULT_FEATURE_FLAGS[key], true);
  }
  assert.equal(FEATURE_FLAG_LABELS.messages, "Messages");
  assert.equal(FEATURE_FLAG_LABELS.reviews, "Reviews");
  assert.equal(FEATURE_FLAG_LABELS.credentials, "Credentials");
  assert.equal(FEATURE_FLAG_LABELS.unclaimed_offices, "Unclaimed offices");
});

test("normalizeFeatureFlags fills missing keys and ignores unknown rows", () => {
  const flags = normalizeFeatureFlags([
    { key: "messages", enabled: false },
    { key: "not-a-flag", enabled: false },
  ]);
  assert.equal(flags.messages, false);
  assert.equal(flags.reviews, true);
  assert.equal(flags.credentials, true);
  assert.equal(flags.unclaimed_offices, true);
});

for (const key of FEATURE_FLAG_KEYS) {
  test(`admin can turn ${FEATURE_FLAG_LABELS[key]} off`, () => {
    const decision = evaluateFeatureFlagToggle({
      signedIn: true,
      isAdmin: true,
      key,
      currentlyEnabled: true,
    });
    assert.deepEqual(decision, { ok: true, key, nextEnabled: false });
  });

  test(`admin can turn ${FEATURE_FLAG_LABELS[key]} on`, () => {
    const decision = evaluateFeatureFlagToggle({
      signedIn: true,
      isAdmin: true,
      key,
      currentlyEnabled: false,
    });
    assert.deepEqual(decision, { ok: true, key, nextEnabled: true });
  });

  test(`non-admin cannot toggle ${FEATURE_FLAG_LABELS[key]}`, () => {
    const decision = evaluateFeatureFlagToggle({
      signedIn: true,
      isAdmin: false,
      key,
      currentlyEnabled: true,
    });
    assert.equal(decision.ok, false);
    if (!decision.ok) {
      assert.equal(decision.error, "Admin access required.");
    }
  });

  test(`signed-out user cannot toggle ${FEATURE_FLAG_LABELS[key]}`, () => {
    const decision = evaluateFeatureFlagToggle({
      signedIn: false,
      isAdmin: false,
      key,
      currentlyEnabled: true,
    });
    assert.equal(decision.ok, false);
    if (!decision.ok) {
      assert.equal(decision.error, "You must be signed in.");
    }
  });
}

test("unknown feature keys are rejected even for admins", () => {
  assert.equal(isFeatureFlagKey("billing"), false);
  const decision = evaluateFeatureFlagToggle({
    signedIn: true,
    isAdmin: true,
    key: "billing",
    currentlyEnabled: true,
  });
  assert.equal(decision.ok, false);
  if (!decision.ok) {
    assert.equal(decision.error, "Unknown feature flag.");
  }
});

test("disabled feature messages name the flag", () => {
  assert.equal(disabledFeatureMessage("messages"), "Messages is currently turned off.");
  assert.equal(disabledFeatureMessage("unclaimed_offices"), "Unclaimed offices is currently turned off.");
});

test("feature flag migration is idempotent and seeds the four keys", () => {
  const sql = fs.readFileSync(
    path.join(root, "prisma/migrations/4_feature_flags/migration.sql"),
    "utf8",
  );
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "feature_flags"/);
  assert.match(sql, /ON CONFLICT \("key"\) DO NOTHING/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  for (const key of FEATURE_FLAG_KEYS) {
    assert.match(sql, new RegExp(`\\('${key}', true\\)`));
  }
  const schema = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
  assert.match(schema, /model FeatureFlag/);
  assert.match(schema, /@@map\("feature_flags"\)/);
});

test("toggle server action requires admin and revalidates the app layout", () => {
  const source = fs.readFileSync(path.join(root, "src/lib/feature-flags/actions.ts"), "utf8");
  assert.match(source, /evaluateFeatureFlagToggle/);
  assert.match(source, /requireAdmin/);
  assert.match(source, /prisma\.featureFlag\.upsert/);
  assert.match(source, /revalidatePath\("\/", "layout"\)/);
});
