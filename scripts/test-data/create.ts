/**
 * Create a fresh set of test accounts and realistic fake data for TempChair.
 *
 *   npx tsx scripts/test-data/create.ts --dry-run     # show what would be created, no changes
 *   npx tsx scripts/test-data/create.ts              # create
 *   npx tsx scripts/test-data/create.ts --out /path/outside/repo/logins.csv
 *   npx tsx scripts/test-data/create.ts --sql-out /path/outside/repo/rows.sql
 *       # No direct DB connection: auth users via the admin API, app rows written as one
 *       # BEGIN..COMMIT SQL file (no passwords) to run through a SQL API (e.g. the Supabase MCP).
 *       # The caller must first confirm there are no is_test / @tempchair.test rows.
 *
 * - Never runs prisma/seed.ts and never deletes anything.
 * - Refuses to run if any test data already exists (is_test rows, @tempchair.test profiles or auth users).
 * - Every row is marked twice: email on the reserved domain @tempchair.test, and is_test = true.
 * - Auth users are created pre-confirmed through the service-role admin API (test inboxes cannot receive mail).
 * - Each account gets its own strong random password, generated at runtime. Passwords are written
 *   only to the logins file (mode 600, outside the repo). Default:
 *   /workspace/tempchair-test-logins/test-logins-<timestamp>.csv
 *   This script prints only counts and the logins file path.
 *
 * Required env: DIRECT_URL or DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 * Migration 2_test_flags must be applied first.
 */
import { Client } from "pg";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  generateUniquePasswords,
  isTestEmail,
  loginsToCsv,
  TEST_EMAIL_DOMAIN,
  testEmail,
  type LoginRow,
} from "../lib/test-data-core";
import { hasTestFlagColumns } from "../lib/test-data-db";
import { renderSql } from "../lib/sql-literal";

dotenv.config({ path: path.resolve(__dirname, "../../.env.local"), quiet: true });

const REPO_ROOT = path.resolve(__dirname, "../..");
const DEFAULT_OUT_DIR = "/workspace/tempchair-test-logins";

type Specialty = "Hygienist" | "Assistant" | "Dentist";

const WORKERS: { local: string; firstName: string; lastName: string; specialty: Specialty; location: string; experience: string; rate: string; bio: string; certifications: string[]; availability: string }[] = [
  { local: "hannah.brooks", firstName: "Hannah", lastName: "Brooks", specialty: "Hygienist", location: "Boise, ID", experience: "6 years", rate: "$46–54/hr", bio: "Registered dental hygienist focused on preventive care and patient education. Comfortable with periodontal charting and scaling.", certifications: ["RDH License - Idaho", "CPR/BLS", "Local Anesthesia"], availability: "Weekdays and some Saturdays" },
  { local: "daniel.ortiz", firstName: "Daniel", lastName: "Ortiz", specialty: "Assistant", location: "Meridian, ID", experience: "3 years", rate: "$22–27/hr", bio: "Dental assistant with experience in general and pediatric practices. Confident with digital radiography and four-handed dentistry.", certifications: ["Radiology Certified", "CPR/BLS", "OSHA/HIPAA"], availability: "Flexible, including short-notice shifts" },
  { local: "priya.nair", firstName: "Priya", lastName: "Nair", specialty: "Dentist", location: "Eagle, ID", experience: "9 years", rate: "$90–110/hr", bio: "General dentist providing fill-in coverage for family practices. Experienced with restorative and emergency care.", certifications: ["DDS", "State License - Idaho", "DEA Registration"], availability: "Two weeks per month" },
  { local: "marcus.lee", firstName: "Marcus", lastName: "Lee", specialty: "Hygienist", location: "Nampa, ID", experience: "2 years", rate: "$42–48/hr", bio: "Recently licensed hygienist, reliable and eager to support busy practices across the Treasure Valley.", certifications: ["RDH License - Idaho", "CPR/BLS"], availability: "Mondays, Wednesdays, Fridays" },
  { local: "olivia.grant", firstName: "Olivia", lastName: "Grant", specialty: "Assistant", location: "Caldwell, ID", experience: "7 years", rate: "$25–30/hr", bio: "Certified dental assistant with orthodontic and oral surgery experience. Trains new assistants on sterilization workflow.", certifications: ["CDA Certification", "CPR/BLS", "Nitrous Oxide"], availability: "Full-time temp assignments" },
];

const CLINICS: { local: string; name: string; contactName: string; location: string; address: string; phone: string; description: string; premium: boolean }[] = [
  { local: "riverside.dental", name: "Riverside Family Dental (Test)", contactName: "Dr. Karen Whitfield", location: "Boise, ID", address: "410 W Riverside Dr, Boise, ID 83702", phone: "(208) 555-0141", description: "Family dental practice on the Boise River with four operatories and a focus on preventive care.", premium: true },
  { local: "foothills.smiles", name: "Foothills Smiles (Test)", contactName: "Dr. Aaron Mitchell", location: "Eagle, ID", address: "2250 E Foothills Dr, Eagle, ID 83616", phone: "(208) 555-0142", description: "Modern general dentistry office serving Eagle and north Boise.", premium: false },
  { local: "orchard.pediatric", name: "Orchard Pediatric Dentistry (Test)", contactName: "Dr. Megan Alvarez", location: "Meridian, ID", address: "1780 S Orchard St, Meridian, ID 83642", phone: "(208) 555-0143", description: "Pediatric dental practice known for a calm, kid-friendly environment.", premium: false },
  { local: "lakeview.dental", name: "Lakeview Dental Care (Test)", contactName: "Dr. Thomas Reed", location: "Nampa, ID", address: "905 Lakeview Blvd, Nampa, ID 83651", phone: "(208) 555-0144", description: "General and cosmetic dentistry in west Nampa.", premium: false },
];

const ADMIN_LOCAL = "admin";

function day(offset: number): Date {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
}
const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const range = (a: number, b: number) => fmt(day(a)) + " – " + fmt(day(b));

function initialsOf(name: string): string {
  return name.replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

function isInsideRepo(p: string): boolean {
  const rel = path.relative(REPO_ROOT, path.resolve(p));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const outIdx = args.indexOf("--out");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : path.join(DEFAULT_OUT_DIR, "test-logins-" + stamp + ".csv");

  const sqlIdx = args.indexOf("--sql-out");
  const sqlOut = sqlIdx >= 0 ? path.resolve(args[sqlIdx + 1]) : null;
  if (sqlOut && isInsideRepo(sqlOut)) {
    console.error("Refusing to write the SQL file inside the repository.");
    process.exit(1);
  }

  if (isInsideRepo(outFile)) {
    console.error("Refusing to write logins inside the repository. Choose a path outside " + REPO_ROOT + ".");
    process.exit(1);
  }

  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString && !sqlOut) {
    console.error("DIRECT_URL or DATABASE_URL must be set (or use --sql-out).");
    process.exit(1);
  }

  const accounts: LoginRow[] = [
    ...WORKERS.map((w) => ({ email: testEmail(w.local), role: "worker" as const, password: "" })),
    ...CLINICS.map((c) => ({ email: testEmail(c.local), role: "clinic" as const, password: "" })),
    { email: testEmail(ADMIN_LOCAL), role: "admin" as const, password: "" },
  ];

  if (dryRun) {
    console.log("DRY RUN (no changes). Would create:");
    console.log("  workers: " + WORKERS.length + ", clinics: " + CLINICS.length + ", admin: 1 (all @" + TEST_EMAIL_DOMAIN + ", is_test = true)");
    console.log("  jobs, applications, messages, reviews and credentials tied to them");
    console.log("  logins file: " + outFile);
    return;
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to create auth users.");
    process.exit(1);
  }

  const db = sqlOut ? null : new Client({ connectionString });
  if (db) await db.connect();
  const sqlLines: string[] = [];
  const sink = {
    async query(sql: string, params: unknown[] = []): Promise<void> {
      if (db) await db.query(sql, params);
      else sqlLines.push(renderSql(sql, params) + ";");
    },
  };
  const createdAuthIds: string[] = [];
  let loginsWritten = false;
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    if (db && !(await hasTestFlagColumns(db))) {
      throw new Error("is_test columns are missing. Apply migration 2_test_flags first (prisma migrate deploy).");
    }

    // Refuse if test data already exists. In --sql-out mode the caller checks the database.
    const existing = db ? await db.query<{ n: string }>(
      "SELECT (" +
        "(SELECT count(*) FROM worker_profiles WHERE is_test OR lower(email) LIKE $1) +" +
        "(SELECT count(*) FROM clinic_profiles WHERE is_test OR lower(email) LIKE $1) +" +
        "(SELECT count(*) FROM job_postings WHERE is_test) + (SELECT count(*) FROM applications WHERE is_test) +" +
        "(SELECT count(*) FROM messages WHERE is_test) + (SELECT count(*) FROM reviews WHERE is_test) +" +
        "(SELECT count(*) FROM credentials WHERE is_test))::text AS n",
      ["%@" + TEST_EMAIL_DOMAIN],
    ) : { rows: [{ n: "0" }] };
    let existingAuth = 0;
    for (let page = 1; ; page++) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      existingAuth += data.users.filter((u) => isTestEmail(u.email)).length;
      if (data.users.length < 1000) break;
    }
    if (Number(existing.rows[0].n) > 0 || existingAuth > 0) {
      throw new Error(
        "Test data already exists (" + existing.rows[0].n + " rows, " + existingAuth + " auth users). " +
          "Purge it first: npx tsx scripts/purge-demo-accounts.ts --test-data (dry run), then with --apply.",
      );
    }

    const passwords = generateUniquePasswords(accounts.length);
    accounts.forEach((a, i) => (a.password = passwords[i]));

    // Write the logins file first (mode 600) so passwords are never lost if a later step fails.
    fs.mkdirSync(path.dirname(outFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(outFile, loginsToCsv(accounts), { mode: 0o600, flag: "wx" });
    fs.chmodSync(outFile, 0o600);
    loginsWritten = true;

    // Auth users, pre-confirmed. Admin via app_metadata (service-role only), never ADMIN_EMAILS.
    const authId = new Map<string, string>();
    const workerIds = new Map<string, string>();
    const clinicIds = new Map<string, string>();
    for (const w of WORKERS) workerIds.set(w.local, randomUUID());
    for (const c of CLINICS) clinicIds.set(c.local, randomUUID());

    for (const a of accounts) {
      const local = a.email.split("@")[0];
      const profileId = a.role === "worker" ? workerIds.get(local) : a.role === "clinic" ? clinicIds.get(local) : undefined;
      const { data, error } = await supabase.auth.admin.createUser({
        email: a.email,
        password: a.password,
        email_confirm: true,
        user_metadata: { role: a.role, ...(profileId ? { profileId } : {}), is_test: true },
        app_metadata: a.role === "admin" ? { isAdmin: true, is_test: true } : { is_test: true },
      });
      if (error || !data.user) throw new Error("Failed to create auth user " + a.email + ": " + (error?.message ?? "no user"));
      createdAuthIds.push(data.user.id);
      authId.set(a.email, data.user.id);
    }

    await sink.query("BEGIN");
    for (const w of WORKERS) {
      const email = testEmail(w.local);
      await sink.query(
        'INSERT INTO worker_profiles (id, auth_user_id, email, "firstName", "lastName", initials, specialty, location, bio, experience, rating, "reviewCount", certifications, availability, "hourlyRate", is_test, "unsubscribeToken", "createdAt", "updatedAt") ' +
          "VALUES ($1,$2,$3,$4,$5,$6,$7::\"WorkerSpecialty\",$8,$9,$10,0,0,$11,$12,$13,true,gen_random_uuid()::text,now(),now())",
        [workerIds.get(w.local), authId.get(email), email, w.firstName, w.lastName, (w.firstName[0] + w.lastName[0]).toUpperCase(), w.specialty, w.location, w.bio, w.experience, w.certifications, w.availability, w.rate],
      );
    }
    for (const c of CLINICS) {
      const email = testEmail(c.local);
      await sink.query(
        'INSERT INTO clinic_profiles (id, auth_user_id, email, name, "contactName", initials, location, address, phone, description, claimed, "premiumTier", is_test, "unsubscribeToken", "createdAt", "updatedAt") ' +
          "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11,true,gen_random_uuid()::text,now(),now())",
        [clinicIds.get(c.local), authId.get(email), email, c.name, c.contactName, initialsOf(c.name), c.location, c.address, c.phone, c.description, c.premium],
      );
    }

    // Jobs: clinic index, title, type, start/end offsets, hours, rate, status
    const jobs: [number, string, Specialty, number, number, string, string, string][] = [
      [0, "Dental Hygienist", "Hygienist", 5, 9, "40 hrs/week", "$46–54/hr", "open"],
      [0, "Dental Assistant", "Assistant", 12, 13, "16 hrs", "$23–28/hr", "open"],
      [0, "Dental Hygienist", "Hygienist", -20, -16, "40 hrs/week", "$48–55/hr", "completed"],
      [1, "Dental Assistant", "Assistant", 3, 5, "24 hrs", "$22–27/hr", "filled"],
      [1, "Dental Hygienist", "Hygienist", 7, 9, "24 hrs", "$50–58/hr", "open"],
      [1, "Dental Assistant", "Assistant", -40, -38, "24 hrs", "$22–28/hr", "completed"],
      [2, "Pediatric Dental Assistant", "Assistant", 6, 10, "32 hrs/week", "$24–30/hr", "open"],
      [2, "Temporary Dentist", "Dentist", 15, 26, "32 hrs/week", "$90–105/hr", "open"],
      [3, "Dental Hygienist", "Hygienist", 2, 2, "8 hrs", "$45–52/hr", "filled"],
      [3, "Dental Assistant", "Assistant", -12, -11, "16 hrs", "$23–28/hr", "completed"],
      [3, "Temporary Dentist", "Dentist", 20, 24, "40 hrs/week", "$88–100/hr", "cancelled"],
    ];
    const jobIds: string[] = [];
    for (const [ci, title, type, s, e, hours, rate, status] of jobs) {
      const id = randomUUID();
      jobIds.push(id);
      await sink.query(
        'INSERT INTO job_postings (id, "clinicId", title, type, dates, "startDate", "endDate", hours, rate, description, posted, status, is_test, "createdAt", "updatedAt") ' +
          "VALUES ($1,$2,$3,$4::\"WorkerSpecialty\",$5,$6,$7,$8,$9,$10,$11,$12::\"JobStatus\",true,now(),now())",
        [id, clinicIds.get(CLINICS[ci].local), title, type, range(s, e), day(s), day(e), hours, rate, title + " needed at " + CLINICS[ci].name.replace(" (Test)", "") + " for " + range(s, e) + ".", status === "open" ? "Recently posted" : "Posted earlier", status],
      );
    }

    // Applications: job index, worker index, status
    const apps: [number, number, string, string][] = [
      [0, 0, "pending", "I am available all week and enjoy preventive hygiene visits."],
      [0, 3, "pending", "Happy to cover these hygiene days."],
      [1, 1, "pending", "Available both days and comfortable with digital X-rays."],
      [2, 0, "accepted", "Glad to help cover this week."],
      [3, 4, "accepted", "I can start right away."],
      [3, 1, "rejected", "Available for these dates."],
      [4, 3, "pending", "Interested in these hygiene days."],
      [5, 1, "accepted", "Thanks for having me."],
      [6, 4, "pending", "I have pediatric assisting experience."],
      [7, 2, "pending", "Available for the full two weeks."],
      [8, 0, "accepted", "I can cover this day."],
      [9, 4, "accepted", "Thank you for the opportunity."],
    ];
    const appIds: string[] = [];
    for (const [ji, wi, status, note] of apps) {
      const id = randomUUID();
      appIds.push(id);
      await sink.query(
        'INSERT INTO applications (id, "jobId", "workerId", "appliedDate", status, "coverNote", is_test, "createdAt", "updatedAt") ' +
          "VALUES ($1,$2,$3,$4,$5::\"ApplicationStatus\",$6,true,now(),now())",
        [id, jobIds[ji], workerIds.get(WORKERS[wi].local), fmt(day(-3)), status, note],
      );
    }

    // Messages on a few applications: application index, sender role, content
    const msgs: [number, "worker" | "clinic", string][] = [
      [0, "clinic", "Hi Hannah, thanks for applying. Are you available for a quick call this week?"],
      [0, "worker", "Hi! Yes, I'm free Thursday afternoon."],
      [3, "clinic", "Welcome aboard. Please arrive 15 minutes early on your first day."],
      [4, "worker", "Thank you, looking forward to it. Where should I park?"],
      [4, "clinic", "Park in the lot behind the building; the staff entrance is on the east side."],
      [10, "clinic", "Thanks for covering. The schedule is ready at the front desk."],
    ];
    for (const [ai, role, content] of msgs) {
      const [ji, wi] = apps[ai];
      const senderName = role === "worker" ? WORKERS[wi].firstName + " " + WORKERS[wi].lastName : CLINICS[jobs[ji][0]].name.replace(" (Test)", "");
      await sink.query(
        'INSERT INTO messages (id, "applicationId", "senderRole", "senderName", content, is_test, "createdAt") VALUES ($1,$2,$3::"UserRole",$4,$5,true,now())',
        [randomUUID(), appIds[ai], role, senderName, content],
      );
    }

    // Reviews on completed jobs: job index, worker index, clinic index, direction, rating, comment, private
    const reviews: [number, number, number, "c2w" | "w2c", number, string, boolean][] = [
      [2, 0, 0, "c2w", 5, "Hannah was thorough and patients loved her. We would book her again.", false],
      [2, 0, 0, "w2c", 5, "Well-organized office with a friendly team.", false],
      [5, 1, 1, "c2w", 4, "Daniel was reliable and quick to learn our setup.", false],
      [5, 1, 1, "w2c", 4, "Good equipment and clear communication.", true],
      [9, 4, 3, "c2w", 5, "Olivia handled a busy schedule with ease.", true],
    ];
    for (const [ji, wi, ci, dir, rating, comment, priv] of reviews) {
      const wName = WORKERS[wi].firstName + " " + WORKERS[wi].lastName;
      const cName = CLINICS[ci].name.replace(" (Test)", "");
      const fromClinic = dir === "c2w";
      await sink.query(
        'INSERT INTO reviews (id, "fromWorkerId", "fromClinicId", "fromRole", "fromName", "toWorkerId", "toClinicId", "toRole", rating, comment, date, "isPrivate", "jobId", is_test, "createdAt") ' +
          "VALUES ($1,$2,$3,$4::\"UserRole\",$5,$6,$7,$8::\"UserRole\",$9,$10,$11,$12,$13,true,now())",
        [
          randomUUID(),
          fromClinic ? null : workerIds.get(WORKERS[wi].local),
          fromClinic ? clinicIds.get(CLINICS[ci].local) : null,
          fromClinic ? "clinic" : "worker",
          fromClinic ? cName : wName,
          fromClinic ? workerIds.get(WORKERS[wi].local) : null,
          fromClinic ? null : clinicIds.get(CLINICS[ci].local),
          fromClinic ? "worker" : "clinic",
          rating, comment, fmt(day(-5)), priv, jobIds[ji],
        ],
      );
    }

    // Credentials (no files uploaded)
    const creds: [number, string, string, boolean][] = [
      [0, "STATE_LICENSE", "Idaho RDH License", true],
      [0, "CPR_BLS", "CPR/BLS Certification", true],
      [1, "RADIOLOGY", "Dental Radiography Certificate", false],
      [2, "DEA_REGISTRATION", "DEA Registration", true],
      [4, "CDA_CERTIFICATION", "CDA Certification", true],
    ];
    for (const [wi, type, name, verified] of creds) {
      await sink.query(
        'INSERT INTO credentials (id, "workerId", type, name, verified, is_test, "createdAt", "updatedAt") VALUES ($1,$2,$3::"CredentialType",$4,$5,true,now(),now())',
        [randomUUID(), workerIds.get(WORKERS[wi].local), type, name, verified],
      );
    }


    // Ratings from public reviews
    await sink.query(
      'UPDATE worker_profiles w SET rating = s.avg, "reviewCount" = s.n FROM (SELECT "toWorkerId" AS id, avg(rating)::float AS avg, count(*)::int AS n FROM reviews WHERE "toWorkerId" IS NOT NULL AND NOT "isPrivate" GROUP BY "toWorkerId") s WHERE w.id = s.id AND w.is_test',
    );
    await sink.query(
      'UPDATE clinic_profiles c SET rating = s.avg, "reviewCount" = s.n FROM (SELECT "toClinicId" AS id, avg(rating)::float AS avg, count(*)::int AS n FROM reviews WHERE "toClinicId" IS NOT NULL AND NOT "isPrivate" GROUP BY "toClinicId") s WHERE c.id = s.id AND c.is_test',
    );
    await sink.query("COMMIT");

    if (sqlOut) {
      fs.mkdirSync(path.dirname(sqlOut), { recursive: true, mode: 0o700 });
      fs.writeFileSync(sqlOut, sqlLines.join("\n") + "\n", { mode: 0o600, flag: "wx" });
      fs.chmodSync(sqlOut, 0o600);
    }

    console.log("Test data created:");
    console.log("  auth users: " + createdAuthIds.length + " (" + WORKERS.length + " workers, " + CLINICS.length + " clinics, 1 admin)");
    console.log("  jobs: " + jobs.length + ", applications: " + apps.length + ", messages: " + msgs.length + ", reviews: " + reviews.length + ", credentials: " + creds.length);
    console.log("Logins file (mode 600): " + outFile);
    if (sqlOut) console.log("App-row SQL (mode 600, run it to finish): " + sqlOut);
  } catch (err) {
    if (db) await db.query("ROLLBACK").catch(() => {});
    for (const id of createdAuthIds) await supabase.auth.admin.deleteUser(id).catch(() => {});
    if (loginsWritten) fs.rmSync(outFile, { force: true });
    console.error("Test data creation failed; created auth users were removed.", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    if (db) await db.end();
  }
}

main();
