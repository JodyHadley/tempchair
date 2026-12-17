/**
 * Targeted purge of the 6 demo accounts listed in docs/TEST-ACCOUNTS.md.
 *
 *   npx tsx scripts/purge-demo-accounts.ts            # dry run (default): prints what would be deleted
 *   npx tsx scripts/purge-demo-accounts.ts --execute --confirm PURGE-DEMO-ACCOUNTS --backup-file <dump>
 *
 * - Matches ONLY the six exact demo emails (case-insensitive). No wildcards.
 * - Deletes dependent rows in foreign-key-safe order inside one transaction.
 * - Deletes the matching Supabase Auth users through the admin API afterwards.
 * - Never runs prisma/seed.ts.
 * - Refuses to --execute without a backup file (see docs/runbooks/demo-accounts.md).
 *
 * Required env: DIRECT_URL or DATABASE_URL.
 * For --execute also: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */
import { Client } from "pg";
import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(__dirname, "../.env.local"), quiet: true });

export const DEMO_EMAILS = [
  "sarah@test.com",
  "michael@test.com",
  "emily@test.com",
  "boise@test.com",
  "eagle@test.com",
  "meridian@test.com",
] as const;

const CONFIRM_PHRASE = "PURGE-DEMO-ACCOUNTS";

type Row = Record<string, unknown>;

async function ids(db: Client, sql: string, params: unknown[]): Promise<string[]> {
  const res = await db.query<{ id: string }>(sql, params);
  return res.rows.map((r) => r.id);
}

async function listAuthUsersByEmail(emails: string[]) {
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const wanted = new Set(emails);
  const found: { id: string; email: string }[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) {
      const email = (u.email ?? "").trim().toLowerCase();
      if (wanted.has(email)) found.push({ id: u.id, email });
    }
    if (data.users.length < 1000) break;
  }
  return { supabase, found };
}

async function main() {
  const args = process.argv.slice(2);
  const execute = args.includes("--execute");
  const confirmIdx = args.indexOf("--confirm");
  const confirm = confirmIdx >= 0 ? args[confirmIdx + 1] : undefined;
  const backupIdx = args.indexOf("--backup-file");
  const backupFile = backupIdx >= 0 ? args[backupIdx + 1] : undefined;

  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DIRECT_URL or DATABASE_URL must be set.");
    process.exit(1);
  }
  if (execute && confirm !== CONFIRM_PHRASE) {
    console.error(`--execute requires --confirm ${CONFIRM_PHRASE}`);
    process.exit(1);
  }
  if (execute && !backupFile) {
    console.error("--execute requires --backup-file <path to verified pg_dump taken just before>.");
    process.exit(1);
  }
  if (execute && backupFile) {
    const fs = await import("node:fs");
    if (!fs.existsSync(backupFile)) {
      console.error(`Backup file not found: ${backupFile}`);
      process.exit(1);
    }
  }

  const emails = DEMO_EMAILS.map((e) => e.toLowerCase());
  const db = new Client({ connectionString });
  await db.connect();

  console.log(execute ? "MODE: EXECUTE" : "MODE: DRY RUN (no changes)");
  console.log(`Target emails: ${emails.join(", ")}`);

  try {
    await db.query("BEGIN");

    const workers = await db.query<Row>(
      `SELECT id, email FROM worker_profiles WHERE lower(email) = ANY($1::text[])`,
      [emails],
    );
    const clinics = await db.query<Row>(
      `SELECT id, email, name FROM clinic_profiles WHERE lower(email) = ANY($1::text[])`,
      [emails],
    );
    const workerIds = workers.rows.map((r) => r.id as string);
    const clinicIds = clinics.rows.map((r) => r.id as string);

    console.log(`Demo worker profiles: ${workerIds.length}`, workers.rows.map((r) => r.email));
    console.log(`Demo clinic profiles: ${clinicIds.length}`, clinics.rows.map((r) => r.email));

    // Jobs posted by demo clinics.
    const jobIds = await ids(
      db,
      `SELECT id FROM job_postings WHERE "clinicId" = ANY($1::text[])`,
      [clinicIds],
    );
    // Applications by demo workers, or on demo clinic jobs (may include real workers who applied to demo jobs).
    const applicationIds = await ids(
      db,
      `SELECT id FROM applications WHERE "workerId" = ANY($1::text[]) OR "jobId" = ANY($2::text[])`,
      [workerIds, jobIds],
    );
    const realApplicantsOnDemoJobs = await db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM applications
         WHERE "jobId" = ANY($1::text[]) AND NOT ("workerId" = ANY($2::text[]))`,
      [jobIds, workerIds],
    );
    const demoAppsOnRealJobs = await db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM applications
         WHERE "workerId" = ANY($1::text[]) AND NOT ("jobId" = ANY($2::text[]))`,
      [workerIds, jobIds],
    );

    const messageCount = await db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM messages WHERE "applicationId" = ANY($1::text[])`,
      [applicationIds],
    );
    // Reviews attached to demo jobs, or written by / about demo profiles.
    const reviewIds = await ids(
      db,
      `SELECT id FROM reviews
         WHERE "jobId" = ANY($1::text[])
            OR "fromWorkerId" = ANY($2::text[]) OR "toWorkerId" = ANY($2::text[])
            OR "fromClinicId" = ANY($3::text[]) OR "toClinicId" = ANY($3::text[])`,
      [jobIds, workerIds, clinicIds],
    );
    const credentialCount = await db.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM credentials WHERE "workerId" = ANY($1::text[])`,
      [workerIds],
    );

    console.log("Rows that would be deleted:");
    console.log(`  messages:        ${messageCount.rows[0].n}`);
    console.log(`  reviews:         ${reviewIds.length}`);
    console.log(`  applications:    ${applicationIds.length}`);
    console.log(`    of which real workers' applications to demo clinic jobs: ${realApplicantsOnDemoJobs.rows[0].n}`);
    console.log(`    of which demo workers' applications to real clinic jobs: ${demoAppsOnRealJobs.rows[0].n}`);
    console.log(`  credentials:     ${credentialCount.rows[0].n}`);
    console.log(`  job_postings:    ${jobIds.length}`);
    console.log(`  worker_profiles: ${workerIds.length}`);
    console.log(`  clinic_profiles: ${clinicIds.length}`);

    const haveSupabase =
      !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
    let authUsers: { id: string; email: string }[] = [];
    let supabaseAdmin: Awaited<ReturnType<typeof listAuthUsersByEmail>>["supabase"] | null = null;
    if (haveSupabase) {
      const r = await listAuthUsersByEmail(emails);
      supabaseAdmin = r.supabase;
      authUsers = r.found;
      console.log(`  Supabase auth users: ${authUsers.length}`, authUsers.map((u) => u.email));
    } else {
      console.log("  Supabase auth users: not checked (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY unset)");
    }

    if (!execute) {
      await db.query("ROLLBACK");
      console.log("Dry run complete. Nothing was changed.");
      return;
    }
    if (!supabaseAdmin) {
      throw new Error("Refusing to execute: Supabase admin credentials are required to delete auth users.");
    }

    // FK-safe order (all FKs are RESTRICT except reviews -> profiles, which are SET NULL).
    const del = async (label: string, sql: string, params: unknown[]) => {
      const res = await db.query(sql, params);
      console.log(`  deleted ${label}: ${res.rowCount}`);
    };
    await del("messages", `DELETE FROM messages WHERE "applicationId" = ANY($1::text[])`, [applicationIds]);
    await del("reviews", `DELETE FROM reviews WHERE id = ANY($1::text[])`, [reviewIds]);
    await del("applications", `DELETE FROM applications WHERE id = ANY($1::text[])`, [applicationIds]);
    await del("credentials", `DELETE FROM credentials WHERE "workerId" = ANY($1::text[])`, [workerIds]);
    await del("job_postings", `DELETE FROM job_postings WHERE id = ANY($1::text[])`, [jobIds]);
    await del("worker_profiles", `DELETE FROM worker_profiles WHERE id = ANY($1::text[])`, [workerIds]);
    await del("clinic_profiles", `DELETE FROM clinic_profiles WHERE id = ANY($1::text[])`, [clinicIds]);
    await db.query("COMMIT");
    console.log("Database changes committed.");

    // Auth users last: if this fails, rerun; the DB part is idempotent.
    for (const u of authUsers) {
      const { error } = await supabaseAdmin.auth.admin.deleteUser(u.id);
      console.log(error ? `  FAILED to delete auth user ${u.email}: ${error.message}` : `  deleted auth user ${u.email}`);
    }
    console.log("Purge complete. Re-run without --execute to confirm zero matches.");
  } catch (err) {
    await db.query("ROLLBACK").catch(() => {});
    console.error("Purge failed; database transaction rolled back.", err);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main();
