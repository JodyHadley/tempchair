import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateSignUp } from "@/lib/auth/signup-validation";
import {
  applyPreferenceSave,
  applyResubscribe,
  applyUnsubscribe,
  canSendEmail,
  chunkItems,
  explicitSendConfirmed,
  findWorkerByUnsubscribeToken,
  generateUnsubscribeToken,
  handleOneClickUnsubscribe,
  marketingFromAddress,
  newWorkerEmailFields,
  parseAdminEmailDraft,
  physicalMailingAddress,
  RESEND_BATCH_LIMIT,
  shouldRewriteUnsubscribePost,
  type EmailPrefState,
} from "@/lib/email/core";
import {
  filterAdminAudience,
  filterJobAlertRecipients,
  isTestIdentity,
  jobAlertsAreTestTraffic,
  locationsMatch,
  matchesLocationFilter,
  type JobAlertJob,
  type MailWorker,
} from "@/lib/email/match";
import { buildJobAlertEmail, buildPromotionalEmail } from "@/lib/email/template";

const root = path.resolve(__dirname, "..");

function fd(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

const basePref = (): EmailPrefState => ({
  jobAlertsOptIn: true,
  marketingOptIn: true,
  jobAlertsOptInAt: new Date("2026-01-01T00:00:00Z"),
  marketingOptInAt: new Date("2026-01-02T00:00:00Z"),
  unsubscribedAt: null,
});

function worker(overrides: Partial<MailWorker> = {}): MailWorker {
  return {
    id: overrides.id ?? "w1",
    email: "jane@example.com",
    firstName: "Jane",
    specialty: "Hygienist",
    location: "Boise, ID",
    isTest: false,
    jobAlertsOptIn: true,
    marketingOptIn: false,
    unsubscribedAt: null,
    unsubscribeToken: generateUnsubscribeToken(),
    ...overrides,
  };
}

function openJob(overrides: Partial<JobAlertJob> = {}): JobAlertJob {
  return {
    type: "Hygienist",
    isTest: false,
    status: "open",
    expiresAt: new Date("2027-01-01T00:00:00Z"),
    endDate: new Date("2027-01-15T00:00:00Z"),
    clinicLocation: "Boise, ID",
    ...overrides,
  };
}

test("unsubscribe token lookup is exact and case-insensitive, and a full unsubscribe updates flags", () => {
  const token = generateUnsubscribeToken();
  const rows = [
    { unsubscribeToken: token, email: "jane@example.com" },
    { unsubscribeToken: generateUnsubscribeToken(), email: "other@example.com" },
  ];
  assert.equal(findWorkerByUnsubscribeToken(rows, "nope"), null);
  assert.equal(findWorkerByUnsubscribeToken(rows, token.slice(0, 20)), null);
  const found = findWorkerByUnsubscribeToken(rows, token.toUpperCase());
  assert.equal(found?.email, "jane@example.com");

  const now = new Date("2026-12-18T00:00:00Z");
  const next = applyUnsubscribe(basePref(), "all", now);
  assert.equal(next.suppression, "upsert");
  assert.equal(next.state.jobAlertsOptIn, false);
  assert.equal(next.state.marketingOptIn, false);
  assert.equal(next.state.jobAlertsOptInAt, null);
  assert.equal(next.state.unsubscribedAt, now);

  const partial = applyUnsubscribe(basePref(), "job_alerts", now);
  assert.equal(partial.suppression, "none");
  assert.equal(partial.state.jobAlertsOptIn, false);
  assert.equal(partial.state.marketingOptIn, true);
  assert.equal(partial.state.unsubscribedAt, null);

  const back = applyResubscribe(next.state, "marketing", now);
  assert.equal(back.suppression, "delete");
  assert.equal(back.state.marketingOptIn, true);
  assert.equal(back.state.jobAlertsOptIn, false);
  assert.equal(back.state.unsubscribedAt, null);
});

test("preference save clears suppression when either list is re-enabled", () => {
  const now = new Date("2026-12-18T00:00:00Z");
  const off = applyUnsubscribe(basePref(), "all", now).state;
  const saved = applyPreferenceSave(off, { jobAlertsOptIn: true, marketingOptIn: false }, now);
  assert.equal(saved.suppression, "delete");
  assert.equal(saved.state.jobAlertsOptIn, true);
  assert.equal(saved.state.unsubscribedAt, null);
  assert.equal(saved.state.jobAlertsOptInAt, now);

  const bothOff = applyPreferenceSave(basePref(), { jobAlertsOptIn: false, marketingOptIn: false }, now);
  assert.equal(bothOff.suppression, "upsert");
  assert.equal(bothOff.state.unsubscribedAt, now);
});

test("new worker consent stores timestamps only for checked lists and a unique token", () => {
  const now = new Date("2026-12-18T00:00:00Z");
  const fields = newWorkerEmailFields({ jobAlertsOptIn: true, marketingOptIn: false, now });
  assert.equal(fields.jobAlertsOptIn, true);
  assert.equal(fields.marketingOptIn, false);
  assert.equal(fields.jobAlertsOptInAt, now);
  assert.equal(fields.marketingOptInAt, null);
  assert.equal(fields.unsubscribeToken.length, 64);
  assert.notEqual(fields.unsubscribeToken, newWorkerEmailFields({ jobAlertsOptIn: true, marketingOptIn: false }).unsubscribeToken);
});

test("signup checkboxes map to worker consent and default markup opts into job alerts only", () => {
  const on = validateSignUp(fd({
    role: "worker",
    firstName: "Jane",
    lastName: "Doe",
    specialty: "Hygienist",
    email: "jane@example.com",
    password: "longenough",
    jobAlertsOptIn: "on",
  }));
  assert.equal(on.ok, true);
  if (on.ok && on.profile.role === "worker") {
    assert.equal(on.profile.jobAlertsOptIn, true);
    assert.equal(on.profile.marketingOptIn, false);
  }
  const off = validateSignUp(fd({
    role: "worker",
    firstName: "Jane",
    lastName: "Doe",
    specialty: "Hygienist",
    email: "jane@example.com",
    password: "longenough",
  }));
  assert.equal(off.ok, true);
  if (off.ok && off.profile.role === "worker") {
    assert.equal(off.profile.jobAlertsOptIn, false);
    assert.equal(off.profile.marketingOptIn, false);
  }

  const consent = fs.readFileSync(path.join(root, "src/components/email/email-consent-fields.tsx"), "utf8");
  assert.match(consent, /name="jobAlertsOptIn"/);
  assert.match(consent, /defaultChecked: true/);
  assert.match(consent, /name="marketingOptIn"/);
  assert.match(consent, /defaultChecked: false/);
  assert.match(consent, /Email me when new dental jobs match my profile/);
  assert.match(consent, /Email me TempChair tips, updates, and promotions/);
  const signup = fs.readFileSync(path.join(root, "src/app/(auth)/sign-up/page.tsx"), "utf8");
  assert.match(signup, /role === "worker" \? <EmailConsentFields \/> : <EmailConsentFields includeJobAlerts=\{false\} \/>/);
  const google = fs.readFileSync(path.join(root, "src/components/auth/google-profile-setup.tsx"), "utf8");
  assert.match(google, /const \[jobAlertsOptIn, setJobAlertsOptIn\] = useState\(true\)/);
  assert.match(google, /const \[marketingOptIn, setMarketingOptIn\] = useState\(false\)/);
});

test("RFC 8058 one-click POST unsubscribes only when the body and content type match", async () => {
  const token = generateUnsubscribeToken();
  const calls: { token: string; scope: string }[] = [];
  const mutate = async (nextToken: string, scope: "all" | "job_alerts" | "marketing") => {
    calls.push({ token: nextToken, scope });
    return "updated" as const;
  };

  const ok = await handleOneClickUnsubscribe(
    {
      contentType: "application/x-www-form-urlencoded; charset=utf-8",
      body: "List-Unsubscribe=One-Click",
      token: token.toUpperCase(),
      scope: "marketing",
    },
    mutate,
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.body, "Unsubscribed");
  assert.deepEqual(calls, [{ token, scope: "marketing" }]);

  const defaultScope = await handleOneClickUnsubscribe(
    {
      contentType: "application/x-www-form-urlencoded",
      body: "List-Unsubscribe=One-Click\n",
      token,
      scope: null,
    },
    mutate,
  );
  assert.equal(defaultScope.status, 200);
  assert.equal(calls[1]?.scope, "all");

  calls.length = 0;
  const badBody = await handleOneClickUnsubscribe(
    { contentType: "application/x-www-form-urlencoded", body: "email=jane@example.com", token, scope: "all" },
    mutate,
  );
  assert.equal(badBody.status, 400);
  const badType = await handleOneClickUnsubscribe(
    { contentType: "text/plain", body: "List-Unsubscribe=One-Click", token, scope: "all" },
    mutate,
  );
  assert.equal(badType.status, 400);
  const missing = await handleOneClickUnsubscribe(
    { contentType: "application/x-www-form-urlencoded", body: "List-Unsubscribe=One-Click", token: "preview", scope: "all" },
    mutate,
  );
  assert.equal(missing.status, 400);
  assert.equal(calls.length, 0);

  const unknown = await handleOneClickUnsubscribe(
    { contentType: "application/x-www-form-urlencoded", body: "List-Unsubscribe=One-Click", token, scope: "job_alerts" },
    async () => "missing",
  );
  assert.equal(unknown.status, 404);
  const down = await handleOneClickUnsubscribe(
    { contentType: "application/x-www-form-urlencoded", body: "List-Unsubscribe=One-Click", token, scope: "all" },
    async () => "unavailable",
  );
  assert.equal(down.status, 503);
});

test("one-click rewrite leaves Next.js server actions on /unsubscribe alone", () => {
  assert.equal(
    shouldRewriteUnsubscribePost({
      method: "POST",
      pathname: "/unsubscribe",
      contentType: "application/x-www-form-urlencoded",
      nextAction: null,
    }),
    true,
  );
  assert.equal(
    shouldRewriteUnsubscribePost({
      method: "POST",
      pathname: "/unsubscribe/",
      contentType: "application/x-www-form-urlencoded; charset=UTF-8",
      nextAction: null,
    }),
    true,
  );
  assert.equal(
    shouldRewriteUnsubscribePost({
      method: "POST",
      pathname: "/unsubscribe",
      contentType: "application/x-www-form-urlencoded",
      nextAction: "abc",
    }),
    false,
  );
  assert.equal(
    shouldRewriteUnsubscribePost({
      method: "GET",
      pathname: "/unsubscribe",
      contentType: "application/x-www-form-urlencoded",
      nextAction: null,
    }),
    false,
  );
});

test("suppression and opt-in flags are enforced before a send", () => {
  assert.equal(canSendEmail({ kind: "job_alerts", jobAlertsOptIn: true, marketingOptIn: false, unsubscribedAt: null, suppressed: false }), true);
  assert.equal(canSendEmail({ kind: "job_alerts", jobAlertsOptIn: true, marketingOptIn: true, unsubscribedAt: null, suppressed: true }), false);
  assert.equal(canSendEmail({ kind: "marketing", jobAlertsOptIn: true, marketingOptIn: true, unsubscribedAt: new Date(), suppressed: false }), false);
  assert.equal(canSendEmail({ kind: "job_alerts", jobAlertsOptIn: false, marketingOptIn: true, unsubscribedAt: null, suppressed: false }), false);
  assert.equal(canSendEmail({ kind: "marketing", jobAlertsOptIn: true, marketingOptIn: false, unsubscribedAt: null, suppressed: false }), false);
  assert.equal(canSendEmail({ kind: "marketing", jobAlertsOptIn: false, marketingOptIn: true, unsubscribedAt: null, suppressed: false }), true);
});

test("job-match recipients match specialty and location and isolate test traffic", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const real = worker();
  const blank = worker({ id: "blank", email: "blank@example.com", location: "  " });
  const meridian = worker({ id: "meridian", email: "meridian@example.com", location: "Meridian, ID" });
  const nampa = worker({ id: "nampa", email: "nampa@example.com", location: "Nampa" });
  const portland = worker({ id: "portland", email: "portland@example.com", location: "Portland, OR" });
  const assistant = worker({ id: "assistant", email: "assistant@example.com", specialty: "Assistant" });
  const optedOut = worker({ id: "out", email: "out@example.com", jobAlertsOptIn: false });
  const suppressedWorker = worker({ id: "sup", email: "sup@example.com" });
  const flagged = worker({ id: "flagged", email: "flagged@example.com", isTest: true });
  const testDomain = worker({ id: "domain", email: "hannah.brooks@tempchair.test", isTest: false });
  const unsubscribed = worker({ id: "gone", email: "gone@example.com", unsubscribedAt: now });
  const badToken = worker({ id: "bad", email: "bad@example.com", unsubscribeToken: "short" });

  const pool = [real, blank, meridian, nampa, portland, assistant, optedOut, suppressedWorker, flagged, testDomain, unsubscribed, badToken];
  const suppressed = new Set(["sup@example.com"]);
  const realIds = filterJobAlertRecipients(pool, openJob(), suppressed, now).map((row) => row.id);
  assert.deepEqual(realIds.sort(), ["blank", "meridian", "nampa", "w1"]);

  const testIds = filterJobAlertRecipients(pool, openJob({ isTest: true }), suppressed, now).map((row) => row.id);
  assert.deepEqual(testIds.sort(), ["domain", "flagged"]);

  assert.deepEqual(filterJobAlertRecipients(pool, openJob({ status: "filled" }), suppressed, now), []);
  assert.deepEqual(
    filterJobAlertRecipients(pool, openJob({ expiresAt: new Date("2026-05-01T00:00:00Z") }), suppressed, now),
    [],
  );
  assert.deepEqual(
    filterJobAlertRecipients(pool, openJob({ endDate: new Date("2026-05-01T00:00:00Z") }), suppressed, now),
    [],
  );
  assert.equal(locationsMatch("", "Boise, ID"), true);
  assert.equal(locationsMatch("Seattle, WA", "Boise, ID"), false);
  assert.equal(isTestIdentity(testDomain), true);
  assert.equal(isTestIdentity(real), false);
  assert.equal(jobAlertsAreTestTraffic(false, true), true);
  assert.equal(jobAlertsAreTestTraffic(false, false), false);
});

test("admin audience filter excludes test, suppressed, and the wrong opt-in list", () => {
  const promo = worker({ id: "promo", email: "promo@example.com", marketingOptIn: true, jobAlertsOptIn: false, specialty: "Dentist", location: "Eagle, ID" });
  const alerts = worker({ id: "alerts", email: "alerts@example.com", location: "Meridian, ID" });
  const both = worker({ id: "both", email: "both@example.com", marketingOptIn: true, location: "" });
  const testWorker = worker({ id: "test", email: "ada@tempchair.test", marketingOptIn: true, jobAlertsOptIn: true });
  const suppressedWorker = worker({ id: "sup", email: "sup@example.com", marketingOptIn: true, jobAlertsOptIn: true });
  const unsubscribed = worker({
    id: "gone",
    email: "gone@example.com",
    marketingOptIn: true,
    jobAlertsOptIn: true,
    unsubscribedAt: new Date(),
  });
  const pool = [promo, alerts, both, testWorker, suppressedWorker, unsubscribed];
  const suppressed = new Set(["sup@example.com"]);

  const marketing = filterAdminAudience(pool, { audience: "marketing", specialty: "All", location: "", target: "professionals" }, suppressed).map((row) => row.id);
  assert.deepEqual(marketing.sort(), ["both", "promo"]);

  const hygienists = filterAdminAudience(pool, { audience: "job_alerts", specialty: "Hygienist", location: "Boise", target: "professionals" }, suppressed).map((row) => row.id);
  assert.deepEqual(hygienists, ["both"]);
  const anyCity = filterAdminAudience(pool, { audience: "job_alerts", specialty: "Hygienist", location: "", target: "professionals" }, suppressed).map((row) => row.id);
  assert.deepEqual(anyCity.sort(), ["alerts", "both"]);
  assert.equal(matchesLocationFilter("Meridian, ID", "Boise"), false);
  assert.equal(matchesLocationFilter("Meridian, ID", "Idaho"), true);
  assert.equal(matchesLocationFilter("", "Boise"), true);

  const dentists = filterAdminAudience(pool, { audience: "marketing", specialty: "Dentist", location: "ID", target: "professionals" }, suppressed).map((row) => row.id);
  assert.deepEqual(dentists, ["promo"]);
  assert.deepEqual(filterAdminAudience(pool, { audience: "marketing", specialty: "All", location: "", target: "clinics" }, suppressed), []);
});

test("job and promotional mail include one-click headers, address, and unsubscribe links", () => {
  const previousFrom = process.env.EMAIL_MARKETING_FROM;
  const previousAddress = process.env.EMAIL_PHYSICAL_ADDRESS;
  delete process.env.EMAIL_MARKETING_FROM;
  delete process.env.EMAIL_PHYSICAL_ADDRESS;
  try {
    assert.equal(marketingFromAddress(), "TempChair <noreply@notifications.tempchair.com>");
    assert.match(physicalMailingAddress(), /Virtual Business Address Pending/);

    const token = generateUnsubscribeToken();
    const jobMail = buildJobAlertEmail({
      siteUrl: "https://www.tempchair.com",
      physicalAddress: physicalMailingAddress(),
      token,
      firstName: "Jane",
      jobTitle: "Friday hygienist",
      specialty: "Hygienist",
      clinicName: "Boise <Family> Dental",
      clinicLocation: "Boise, ID",
      dates: "Jun 1 – Jun 5",
      hours: "8–5",
      rate: "$50/hr",
      description: "<script>alert(1)</script>",
    });
    assert.equal(jobMail.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    assert.match(jobMail.headers["List-Unsubscribe"] ?? "", new RegExp(`<https://www\\.tempchair\\.com/unsubscribe\\?token=${token}&scope=job_alerts>`));
    assert.match(jobMail.html, /Virtual Business Address Pending/);
    assert.match(jobMail.html, /Unsubscribe/);
    assert.match(jobMail.html, /Email preferences/);
    assert.match(jobMail.html, /Boise &lt;Family&gt; Dental/);
    assert.doesNotMatch(jobMail.html, /<script>/);
    assert.match(jobMail.text, /Unsubscribe: https:\/\/www\.tempchair\.com\/unsubscribe/);

    process.env.EMAIL_MARKETING_FROM = "TempChair News <news@news.tempchair.com>";
    process.env.EMAIL_PHYSICAL_ADDRESS = "TempChair · 100 Main St, Boise, ID 83702";
    assert.equal(marketingFromAddress(), "TempChair News <news@news.tempchair.com>");
    const promo = buildPromotionalEmail({
      siteUrl: "https://www.tempchair.com",
      physicalAddress: physicalMailingAddress(),
      token,
      scope: "marketing",
      firstName: "Jane",
      subject: "June update",
      message: "Hello\nthere",
      kind: "promotion",
    });
    assert.match(promo.html, /100 Main St, Boise, ID 83702/);
    assert.match(promo.headers["List-Unsubscribe"] ?? "", /scope=marketing/);
    assert.match(promo.html, /Hello<br>there/);
    assert.equal(explicitSendConfirmed(true), true);
    assert.equal(explicitSendConfirmed("true"), false);
    const chunks = chunkItems(Array.from({ length: 250 }, (_, index) => index), RESEND_BATCH_LIMIT);
    assert.deepEqual(chunks.map((chunk) => chunk.length), [100, 100, 50]);
    assert.equal(parseAdminEmailDraft({ audience: "marketing", specialty: "All", location: "", kind: "promotion", subject: "Hi", message: "Body" }).ok, true);
    assert.equal(parseAdminEmailDraft({ target: "clinics", audience: "marketing", specialty: "All", location: "", kind: "promotion", subject: "Hi", message: "Body" }).ok, true);
    assert.equal(parseAdminEmailDraft({ target: "both", audience: "marketing", specialty: "Hygienist", location: "Boise", kind: "promotion", subject: "Hi", message: "Body" }).ok, true);
  } finally {
    if (previousFrom === undefined) delete process.env.EMAIL_MARKETING_FROM;
    else process.env.EMAIL_MARKETING_FROM = previousFrom;
    if (previousAddress === undefined) delete process.env.EMAIL_PHYSICAL_ADDRESS;
    else process.env.EMAIL_PHYSICAL_ADDRESS = previousAddress;
  }
});

test("migration enables RLS and privacy describes the live unsubscribe path", () => {
  const sql = fs.readFileSync(path.join(root, "prisma/migrations/3_email_preferences/migration.sql"), "utf8");
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "jobAlertsOptIn" BOOLEAN NOT NULL DEFAULT false/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "marketingOptIn" BOOLEAN NOT NULL DEFAULT false/);
  assert.match(sql, /gen_random_uuid\(\)::text/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "email_suppressions"/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS "worker_profiles_unsubscribeToken_key"/);

  const privacy = fs.readFileSync(path.join(root, "src/app/privacy/page.tsx"), "utf8");
  assert.doesNotMatch(privacy, /feature coming soon/i);
  assert.match(privacy, /Email Preferences/);
  assert.match(privacy, /one-click unsubscribe/);
  assert.match(privacy, /job-match alerts/);
  assert.match(privacy, /claimed dental clinics/);
  assert.match(privacy, /Unclaimed directory listings are never emailed/);

  const clinicSql = fs.readFileSync(path.join(root, "prisma/migrations/5_clinic_email_preferences/migration.sql"), "utf8");
  assert.match(clinicSql, /ADD COLUMN IF NOT EXISTS "marketingOptIn" BOOLEAN NOT NULL DEFAULT false/);
  assert.match(clinicSql, /WHERE "claimed" = true/);
  assert.match(clinicSql, /CREATE UNIQUE INDEX IF NOT EXISTS "clinic_profiles_unsubscribeToken_key"/);
});
