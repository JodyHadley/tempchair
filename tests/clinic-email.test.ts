import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateSignUp } from "@/lib/auth/signup-validation";
import {
  applyClinicPreferenceSave,
  applyClinicResubscribe,
  applyClinicUnsubscribe,
  canSendClinicEmail,
  generateUnsubscribeToken,
  handleOneClickUnsubscribe,
  newClinicEmailFields,
  parseAdminAudienceFilters,
  type ClinicEmailPrefState,
} from "@/lib/email/core";
import {
  clinicGreetingName,
  dedupeAdminRecipients,
  filterAdminAudience,
  filterAdminClinicAudience,
  type MailClinic,
  type MailWorker,
} from "@/lib/email/match";
import { buildPromotionalEmail } from "@/lib/email/template";

const root = path.resolve(__dirname, "..");

function fd(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

const baseClinicPref = (): ClinicEmailPrefState => ({
  marketingOptIn: true,
  marketingOptInAt: new Date("2026-01-02T00:00:00Z"),
  unsubscribedAt: null,
});

function clinic(overrides: Partial<MailClinic> = {}): MailClinic {
  return {
    id: overrides.id ?? "c1",
    email: "office@example.com",
    name: "Boise Family Dental",
    contactName: "Dr. Jane Smith",
    location: "Boise, ID",
    claimed: true,
    isTest: false,
    marketingOptIn: true,
    unsubscribedAt: null,
    unsubscribeToken: generateUnsubscribeToken(),
    ...overrides,
  };
}

function worker(overrides: Partial<MailWorker> = {}): MailWorker {
  return {
    id: overrides.id ?? "w1",
    email: "jane@example.com",
    firstName: "Jane",
    specialty: "Hygienist",
    location: "Boise, ID",
    isTest: false,
    jobAlertsOptIn: true,
    marketingOptIn: true,
    unsubscribedAt: null,
    unsubscribeToken: generateUnsubscribeToken(),
    ...overrides,
  };
}

test("claimed clinic audience excludes unclaimed, blank email, opt-out, suppression, and test clinics", () => {
  const claimed = clinic();
  const unclaimed = clinic({
    id: "unclaimed",
    email: "directory@example.com",
    claimed: false,
    marketingOptIn: true,
  });
  const noEmail = clinic({ id: "blank", email: "" });
  const optedOut = clinic({ id: "out", email: "out@example.com", marketingOptIn: false });
  const suppressedClinic = clinic({ id: "sup", email: "sup@example.com" });
  const unsubscribed = clinic({ id: "gone", email: "gone@example.com", unsubscribedAt: new Date() });
  const testClinic = clinic({ id: "test", email: "office@tempchair.test", isTest: true });
  const noToken = clinic({ id: "token", email: "token@example.com", unsubscribeToken: null });
  const portland = clinic({ id: "pdx", email: "pdx@example.com", location: "Portland, OR" });
  const pool = [claimed, unclaimed, noEmail, optedOut, suppressedClinic, unsubscribed, testClinic, noToken, portland];
  const suppressed = new Set(["sup@example.com"]);

  const marketing = filterAdminClinicAudience(
    pool,
    { audience: "marketing", specialty: "All", location: "", target: "clinics" },
    suppressed,
  ).map((row) => row.id);
  assert.deepEqual(marketing.sort(), ["c1", "pdx"]);

  const boise = filterAdminClinicAudience(
    pool,
    { audience: "marketing", specialty: "All", location: "Boise", target: "clinics" },
    suppressed,
  ).map((row) => row.id);
  assert.deepEqual(boise, ["c1"]);

  assert.deepEqual(
    filterAdminClinicAudience(pool, { audience: "job_alerts", specialty: "All", location: "", target: "clinics" }, suppressed),
    [],
  );
  assert.deepEqual(
    filterAdminClinicAudience(pool, { audience: "marketing", specialty: "All", location: "", target: "professionals" }, suppressed),
    [],
  );
  assert.equal(clinicGreetingName(claimed), "Dr. Jane Smith");
  assert.equal(canSendClinicEmail({ marketingOptIn: true, unsubscribedAt: null, suppressed: false }), true);
  assert.equal(canSendClinicEmail({ marketingOptIn: true, unsubscribedAt: null, suppressed: true }), false);
});

test("combined admin audience keeps professionals and claimed clinics, never unclaimed offices", () => {
  const workers = [
    worker({ id: "hygienist" }),
    worker({ id: "dentist", email: "dent@example.com", specialty: "Dentist" }),
  ];
  const clinics = [
    clinic({ id: "claimed" }),
    clinic({ id: "unclaimed", email: "unclaimed@example.com", claimed: false }),
  ];
  const suppressed = new Set<string>();
  const filters = { audience: "marketing" as const, specialty: "Hygienist" as const, location: "", target: "both" as const };
  const professionalIds = filterAdminAudience(workers, filters, suppressed).map((row) => row.id);
  const clinicIds = filterAdminClinicAudience(clinics, filters, suppressed).map((row) => row.id);
  assert.deepEqual(professionalIds, ["hygienist"]);
  assert.deepEqual(clinicIds, ["claimed"]);
  assert.equal(clinicIds.includes("unclaimed"), false);

  const jobAlertsBoth = { audience: "job_alerts" as const, specialty: "All" as const, location: "", target: "both" as const };
  assert.deepEqual(filterAdminClinicAudience(clinics, jobAlertsBoth, suppressed), []);
  assert.deepEqual(
    filterAdminAudience(workers, jobAlertsBoth, suppressed).map((row) => row.id).sort(),
    ["dentist", "hygienist"],
  );
});

test("clinic opt-in, unsubscribe, resubscribe, and preference save follow suppression rules", () => {
  const now = new Date("2026-12-20T00:00:00Z");
  const fields = newClinicEmailFields({ marketingOptIn: true, now });
  assert.equal(fields.marketingOptIn, true);
  assert.equal(fields.marketingOptInAt, now);
  assert.equal(fields.unsubscribeToken.length, 64);

  const unsub = applyClinicUnsubscribe(baseClinicPref(), "all", now);
  assert.equal(unsub.suppression, "upsert");
  assert.equal(unsub.state.marketingOptIn, false);
  assert.equal(unsub.state.unsubscribedAt, now);

  const marketingOnly = applyClinicUnsubscribe(baseClinicPref(), "marketing", now);
  assert.equal(marketingOnly.suppression, "none");
  assert.equal(marketingOnly.state.marketingOptIn, false);
  assert.equal(marketingOnly.state.unsubscribedAt, null);

  const ignored = applyClinicUnsubscribe(baseClinicPref(), "job_alerts", now);
  assert.equal(ignored.suppression, "none");
  assert.equal(ignored.state.marketingOptIn, true);

  const back = applyClinicResubscribe(unsub.state, "marketing", now);
  assert.equal(back.suppression, "delete");
  assert.equal(back.state.marketingOptIn, true);
  assert.equal(back.state.unsubscribedAt, null);

  const savedOff = applyClinicPreferenceSave(baseClinicPref(), { marketingOptIn: false }, now);
  assert.equal(savedOff.suppression, "upsert");
  assert.equal(savedOff.state.unsubscribedAt, now);
  const savedOn = applyClinicPreferenceSave(savedOff.state, { marketingOptIn: true }, now);
  assert.equal(savedOn.suppression, "delete");
  assert.equal(savedOn.state.unsubscribedAt, null);
});

test("clinic one-click unsubscribe uses the same RFC 8058 gate as professionals", async () => {
  const token = generateUnsubscribeToken();
  const calls: string[] = [];
  const result = await handleOneClickUnsubscribe(
    {
      contentType: "application/x-www-form-urlencoded",
      body: "List-Unsubscribe=One-Click",
      token,
      scope: "all",
    },
    async (nextToken) => {
      calls.push(nextToken);
      return "updated";
    },
  );
  assert.equal(result.status, 200);
  assert.deepEqual(calls, [token]);

  const mail = buildPromotionalEmail({
    siteUrl: "https://www.tempchair.com",
    physicalAddress: "TempChair · 100 Main St, Boise, ID 83702",
    token,
    scope: "marketing",
    firstName: clinicGreetingName(clinic()),
    subject: "Clinic update",
    message: "Hello clinic",
    kind: "promotion",
  });
  assert.equal(mail.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.match(mail.headers["List-Unsubscribe"] ?? "", new RegExp(`token=${token}`));
  assert.match(mail.html, /Unsubscribe/);
  assert.match(mail.html, /100 Main St, Boise, ID 83702/);
});

test("clinic signup stores marketing consent and composer copy covers claimed clinics", () => {
  const clinicSignup = validateSignUp(fd({
    role: "clinic",
    clinicName: "Smile Dental",
    contactName: "Dr. A",
    email: "office@example.com",
    password: "longenough",
    marketingOptIn: "on",
  }));
  assert.equal(clinicSignup.ok, true);
  if (clinicSignup.ok && clinicSignup.profile.role === "clinic") {
    assert.equal(clinicSignup.profile.marketingOptIn, true);
  }

  const parsed = parseAdminAudienceFilters({
    target: "clinics",
    audience: "marketing",
    location: "Boise",
  });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.filters.target, "clinics");
    assert.equal(parsed.filters.specialty, "All");
  }

  const composer = fs.readFileSync(path.join(root, "src/components/admin/email-workers.tsx"), "utf8");
  assert.match(composer, /Claimed Dental Clinics/);
  assert.match(composer, /Dental Professionals/);
  assert.match(composer, /Both/);
  assert.match(composer, /Unclaimed directory listings/);
  const dashboard = fs.readFileSync(path.join(root, "src/components/dashboard/clinic-dashboard.tsx"), "utf8");
  assert.match(dashboard, /ClinicEmailPreferences/);
  const deliver = fs.readFileSync(path.join(root, "src/lib/email/deliver.ts"), "utf8");
  assert.match(deliver, /clinicProfile\.findUnique/);
  assert.match(deliver, /filterAdminClinicAudience/);
});

test("duplicate emails across a combined send are collapsed", () => {
  const rows = dedupeAdminRecipients([
    { email: "Office@Example.com", id: "w" },
    { email: "office@example.com", id: "c" },
    { email: "other@example.com", id: "o" },
  ]);
  assert.deepEqual(rows.map((row) => row.id), ["w", "o"]);
});
