import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEMO_EMAILS,
  generatePassword,
  generateUniquePasswords,
  isTestEmail,
  loginsToCsv,
  planPurge,
  TEST_EMAIL_DOMAIN,
  testEmail,
  type Snapshot,
} from "../scripts/lib/test-data-core";

const root = path.resolve(__dirname, "..");

test("reserved test domain is a .test domain and matches case-insensitively", () => {
  assert.equal(TEST_EMAIL_DOMAIN, "tempchair.test");
  assert.ok(TEST_EMAIL_DOMAIN.endsWith(".test"));
  assert.equal(testEmail("Hannah.Brooks"), "hannah.brooks@tempchair.test");
  assert.ok(isTestEmail("  Admin@TempChair.Test "));
  assert.ok(!isTestEmail("sarah@test.com"));
  assert.ok(!isTestEmail("x@tempchair.test.example.com"));
  assert.ok(!isTestEmail(null));
});

test("generated passwords are strong and never shared between accounts", () => {
  const pw = generateUniquePasswords(50);
  assert.equal(pw.length, 50);
  assert.equal(new Set(pw).size, 50);
  for (const p of pw) {
    assert.ok(p.length >= 20, "length");
    assert.match(p, /[a-z]/);
    assert.match(p, /[A-Z]/);
    assert.match(p, /[0-9]/);
    assert.match(p, /[!#%*+\-=?@]/);
    assert.notEqual(p, "password");
  }
  assert.notEqual(generatePassword(), generatePassword());
});

test("logins CSV escapes special characters", () => {
  const csv = loginsToCsv([{ email: "a@tempchair.test", role: "worker", password: 'p,a"ss' }]);
  assert.equal(csv, 'email,role,password\na@tempchair.test,worker,"p,a""ss"\n');
});

test("create script marks every inserted row is_test and uses the reserved domain; sign-up never sets is_test", () => {
  const create = fs.readFileSync(path.join(root, "scripts/test-data/create.ts"), "utf8");
  const inserts = create.match(/INSERT INTO \w+ \([^)]*\)/g) ?? [];
  assert.ok(inserts.length >= 7, "expected inserts for all tables");
  for (const ins of inserts) assert.match(ins, /is_test/, ins);
  assert.ok(!/seed/.test(create.replace(/prisma\/seed\.ts/g, "")), "create script must not run the seed");

  for (const f of ["src/lib/db/auth-actions.ts", "prisma/seed.ts"]) {
    const s = fs.readFileSync(path.join(root, f), "utf8");
    assert.ok(!/isTest|is_test/.test(s), f + " must not set is_test");
  }
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = path.join(dir, d.name);
      if (d.isDirectory()) return d.name === "generated" ? [] : walk(p);
      return /\.(ts|tsx)$/.test(d.name) ? [p] : [];
    });
  for (const f of walk(path.join(root, "src"))) {
    const s = fs.readFileSync(f, "utf8");
    assert.ok(!/isTest\s*:\s*true|is_test\s*=\s*true|is_test"?\s*,/.test(s), f + " must not set is_test");
  }
});

test("schema and migration flag every relevant table", () => {
  const sql = fs.readFileSync(path.join(root, "prisma/migrations/2_test_flags/migration.sql"), "utf8");
  for (const t of ["worker_profiles", "clinic_profiles", "job_postings", "applications", "messages", "reviews", "credentials"]) {
    assert.match(sql, new RegExp('ALTER TABLE "' + t + '" ADD COLUMN IF NOT EXISTS "is_test" BOOLEAN NOT NULL DEFAULT false;'));
  }
  const schema = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
  assert.equal((schema.match(/@map\("is_test"\)/g) ?? []).length, 7);
});

test("no password literals in test-data scripts, seed excluded", () => {
  for (const f of ["scripts/test-data/create.ts", "scripts/lib/test-data-core.ts"]) {
    const s = fs.readFileSync(path.join(root, f), "utf8");
    assert.ok(!/password\s*[:=]\s*["'][^"']+["']/i.test(s), f);
  }
});

function snap(): Snapshot {
  return {
    workers: [
      { id: "a0000000-0000-0000-0000-000000000001", email: "sarah@test.com", authUserId: "au-sarah", isTest: false },
      { id: "w-test", email: "hannah.brooks@tempchair.test", authUserId: "au-hannah", isTest: true },
      { id: "w-flagonly", email: "flagonly@example.com", authUserId: null, isTest: true },
      { id: "w-real", email: "real.worker@example.com", authUserId: "au-real", isTest: false },
    ],
    clinics: [
      { id: "b0000000-0000-0000-0000-000000000001", email: "boise@test.com", authUserId: "au-boise", isTest: false },
      { id: "b0000000-0000-0000-0000-000000000004", email: "", authUserId: null, isTest: false },
      { id: "c-test", email: "riverside.dental@tempchair.test", authUserId: "au-river", isTest: true },
      { id: "c-real", email: "real.clinic@example.com", authUserId: "au-realc", isTest: false },
    ],
    jobs: [
      { id: "j-demo", clinicId: "b0000000-0000-0000-0000-000000000001", isTest: false },
      { id: "j-test", clinicId: "c-test", isTest: true },
      { id: "j-real", clinicId: "c-real", isTest: false },
      { id: "j-dir", clinicId: "b0000000-0000-0000-0000-000000000004", isTest: false },
    ],
    applications: [
      { id: "ap-demo", jobId: "j-demo", workerId: "a0000000-0000-0000-0000-000000000001", isTest: false },
      { id: "ap-real-on-demo", jobId: "j-demo", workerId: "w-real", isTest: false },
      { id: "ap-test", jobId: "j-test", workerId: "w-test", isTest: true },
      { id: "ap-real-on-test", jobId: "j-test", workerId: "w-real", isTest: false },
      { id: "ap-test-on-real", jobId: "j-real", workerId: "w-flagonly", isTest: false },
      { id: "ap-real", jobId: "j-real", workerId: "w-real", isTest: false },
    ],
    messages: [
      { id: "m-test", applicationId: "ap-test", isTest: true },
      { id: "m-real-on-test", applicationId: "ap-real-on-test", isTest: false },
      { id: "m-real", applicationId: "ap-real", isTest: false },
    ],
    credentials: [
      { id: "cr-test", workerId: "w-test", isTest: true, fileUrl: "w-test/license.pdf" },
      { id: "cr-flagonly", workerId: "w-real", isTest: true, fileUrl: null },
      { id: "cr-real", workerId: "w-real", isTest: false, fileUrl: null },
    ],
    reviews: [
      { id: "r-test", jobId: "j-test", fromClinicId: "c-test", toWorkerId: "w-test", fromWorkerId: null, toClinicId: null, isTest: true },
      { id: "r-real-about-test", jobId: "j-real", fromClinicId: "c-real", toWorkerId: "w-test", fromWorkerId: null, toClinicId: null, isTest: false },
      { id: "r-real", jobId: "j-real", fromClinicId: "c-real", toWorkerId: "w-real", fromWorkerId: null, toClinicId: null, isTest: false },
      { id: "r-demo", jobId: "j-demo", fromClinicId: "b0000000-0000-0000-0000-000000000001", toWorkerId: "w-real", fromWorkerId: null, toClinicId: null, isTest: false },
    ],
    authUsers: [
      { id: "au-sarah", email: "Sarah@test.com" },
      { id: "au-boise", email: "boise@test.com" },
      { id: "au-hannah", email: "hannah.brooks@tempchair.test" },
      { id: "au-admin-test", email: "admin@tempchair.test" },
      { id: "au-real", email: "real.worker@example.com" },
      { id: "au-realc", email: "real.clinic@example.com" },
    ],
  };
}

test("demo purge selects only the demo accounts and their dependents", () => {
  const p = planPurge("demo", snap());
  assert.deepEqual(p.workerIds, ["a0000000-0000-0000-0000-000000000001"]);
  assert.deepEqual(p.clinicIds, ["b0000000-0000-0000-0000-000000000001"]);
  assert.deepEqual(p.jobIds, ["j-demo"]);
  assert.deepEqual(p.applicationIds.sort(), ["ap-demo", "ap-real-on-demo"]);
  assert.deepEqual(p.reviewIds, ["r-demo"]);
  assert.deepEqual(p.authUsers.map((u) => u.id).sort(), ["au-boise", "au-sarah"]);
  assert.equal(p.notes.outsideApplicationsOnDeletedJobs, 1);
  assert.equal(DEMO_EMAILS.length, 6);
});

test("test-data purge selects is_test rows, reserved-domain users, and dependents, never real rows", () => {
  const p = planPurge("test-data", snap());
  assert.deepEqual(p.workerIds.sort(), ["w-flagonly", "w-test"]);
  assert.deepEqual(p.clinicIds, ["c-test"]);
  assert.deepEqual(p.jobIds, ["j-test"]);
  assert.deepEqual(p.applicationIds.sort(), ["ap-real-on-test", "ap-test", "ap-test-on-real"]);
  assert.deepEqual(p.messageIds.sort(), ["m-real-on-test", "m-test"]);
  assert.deepEqual(p.credentialIds.sort(), ["cr-flagonly", "cr-test"]);
  assert.deepEqual(p.credentialFiles, ["w-test/license.pdf"]);
  assert.deepEqual(p.reviewIds.sort(), ["r-real-about-test", "r-test"]);
  assert.deepEqual(p.authUsers.map((u) => u.id).sort(), ["au-admin-test", "au-hannah"]);
  for (const ids of [p.workerIds, p.clinicIds, p.jobIds, p.applicationIds, p.messageIds, p.reviewIds]) {
    assert.ok(!ids.some((id) => id.includes("demo")), "demo rows are not test data");
  }
  assert.equal(p.notes.outsideApplicationsOnDeletedJobs, 1);
});

test("purge selects profiles by linked auth user email on the test domain", () => {
  const s = snap();
  s.workers.push({ id: "w-linked", email: "changed@example.com", authUserId: "au-linked", isTest: false });
  s.authUsers.push({ id: "au-linked", email: "linked@tempchair.test" });
  const p = planPurge("test-data", s);
  assert.ok(p.workerIds.includes("w-linked"));
  assert.ok(p.authUsers.some((u) => u.id === "au-linked"));
});
