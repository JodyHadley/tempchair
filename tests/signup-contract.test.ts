import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSignUp } from "@/lib/auth/signup-validation";
import { confirmErrorCodeFor } from "@/lib/auth/confirm-error";
import { SIGNUP_EMAIL_COOKIE, SIGNUP_EMAIL_COOKIE_MAX_AGE } from "@/lib/auth/contract";

function fd(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const worker = { role: "worker", firstName: "Jane", lastName: "Doe", specialty: "Hygienist", email: "jane@example.com", password: "longenough" };
const clinic = { role: "clinic", clinicName: "Smile Dental", contactName: "Dr. A", email: "office@example.com", password: "longenough" };

test("valid worker and clinic sign-ups pass; email is lowercased", () => {
  const w = validateSignUp(fd({ ...worker, email: " Jane@Example.com " }));
  assert.equal(w.ok, true);
  if (w.ok) assert.equal(w.email, "jane@example.com");
  assert.equal(validateSignUp(fd(clinic)).ok, true);
});

test("required names per role use the form field names as keys", () => {
  const w = validateSignUp(fd({ ...worker, firstName: "", lastName: " " }));
  assert.equal(w.ok, false);
  if (!w.ok) assert.deepEqual(Object.keys(w.fieldErrors).sort(), ["firstName", "lastName"]);
  const c = validateSignUp(fd({ ...clinic, clinicName: "", contactName: "" }));
  assert.equal(c.ok, false);
  if (!c.ok) assert.deepEqual(Object.keys(c.fieldErrors).sort(), ["clinicName", "contactName"]);
});

test("missing role, bad email and short password are reported", () => {
  const r = validateSignUp(fd({ role: "", email: "nope", password: "short" }));
  assert.equal(r.ok, false);
  if (!r.ok) assert.deepEqual(Object.keys(r.fieldErrors).sort(), ["email", "password", "role"]);
});

test("length caps and specialty check", () => {
  const r = validateSignUp(fd({ ...worker, firstName: "a".repeat(101), specialty: "Wizard", password: "p".repeat(129) }));
  assert.equal(r.ok, false);
  if (!r.ok) assert.deepEqual(Object.keys(r.fieldErrors).sort(), ["firstName", "password", "specialty"]);
});

test("cookie name and lifetime match the frontend contract", () => {
  assert.equal(SIGNUP_EMAIL_COOKIE, "tc_signup_email");
  assert.equal(SIGNUP_EMAIL_COOKIE_MAX_AGE, 1800);
});

test("confirm error mapping", () => {
  assert.equal(confirmErrorCodeFor({ code: "otp_expired" }), "expired");
  assert.equal(confirmErrorCodeFor({ code: "otp_disabled" }), "invalid");
  assert.equal(confirmErrorCodeFor({}), "invalid");
});
