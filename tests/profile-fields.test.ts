import { test } from "node:test";
import assert from "node:assert/strict";
import { pickFields, WORKER_EDITABLE_FIELDS, CLINIC_EDITABLE_FIELDS } from "@/lib/profile-fields";
import { normalizeWebsiteUrl, safeExternalHref } from "@/lib/safe-url";

test("clinic update drops privileged fields", () => {
  const malicious = {
    name: "Clinic",
    description: "d",
    premiumTier: true,
    claimed: true,
    stripeCustomerId: "cus_attacker",
    rating: 5,
    reviewCount: 99,
    authUserId: "someone-else",
    id: "other",
    logoUrl: "https://evil.example/x.png",
  };
  const safe = pickFields(malicious, CLINIC_EDITABLE_FIELDS);
  assert.deepEqual(Object.keys(safe).sort(), ["description", "name"]);
});

test("worker update drops privileged fields", () => {
  const safe = pickFields(
    { bio: "hi", rating: 5, reviewCount: 10, authUserId: "x", email: "new@example.com", verified: true },
    WORKER_EDITABLE_FIELDS,
  );
  assert.deepEqual(safe, { bio: "hi" });
});

test("inherited and non-object input is ignored", () => {
  const proto = Object.create({ premiumTier: true });
  proto.name = "A";
  assert.deepEqual(pickFields(proto, CLINIC_EDITABLE_FIELDS), { name: "A" });
  assert.deepEqual(pickFields(null, CLINIC_EDITABLE_FIELDS), {});
  assert.deepEqual(pickFields("str", CLINIC_EDITABLE_FIELDS), {});
});

test("website accepts only http(s)", () => {
  assert.equal(normalizeWebsiteUrl("https://example.com"), "https://example.com/");
  assert.equal(normalizeWebsiteUrl("example.com"), "https://example.com/");
  assert.equal(normalizeWebsiteUrl("http://example.com/path"), "http://example.com/path");
  assert.equal(normalizeWebsiteUrl(""), null);
  assert.equal(normalizeWebsiteUrl(null), null);
  assert.equal(normalizeWebsiteUrl("javascript:alert(1)"), undefined);
  assert.equal(normalizeWebsiteUrl("JavaScript:alert(1)"), undefined);
  assert.equal(normalizeWebsiteUrl("data:text/html,<script>alert(1)</script>"), undefined);
  assert.equal(normalizeWebsiteUrl("vbscript:msgbox(1)"), undefined);
  assert.equal(safeExternalHref("javascript:alert(1)"), null);
  assert.equal(safeExternalHref("https://ok.example"), "https://ok.example/");
});
