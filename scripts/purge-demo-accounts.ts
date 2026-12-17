/**
 * Purge demo accounts, or (at go-live) all test data.
 *
 *   # Demo accounts (the 6 from docs/TEST-ACCOUNTS.md). Dry run by default.
 *   npx tsx scripts/purge-demo-accounts.ts
 *   npx tsx scripts/purge-demo-accounts.ts --apply --confirm PURGE-DEMO-ACCOUNTS --backup-file <dump>
 *
 *   # All test data created by scripts/test-data/create.ts (is_test rows + @tempchair.test). Dry run by default.
 *   npx tsx scripts/purge-demo-accounts.ts --test-data
 *   npx tsx scripts/purge-demo-accounts.ts --test-data --apply --confirm PURGE-TEST-DATA --backup-file <dump>
 *
 * - Demo mode matches the six exact demo emails (profile email or linked auth user's email,
 *   case-insensitive) and their seed profile IDs. No wildcards.
 * - Test-data mode matches every row with is_test = true and every user on the reserved
 *   test domain, plus everything tied to them.
 * - Dependents are deleted in foreign-key-safe order inside one transaction.
 * - Matching Supabase Auth users are deleted afterwards: inside the same transaction when the
 *   connection can write auth.users, otherwise through the admin API right after commit.
 * - --execute is accepted as an alias of --apply.
 * - Never runs prisma/seed.ts. Refuses to apply without a backup file.
 *
 * Required env: DIRECT_URL or DATABASE_URL.
 * If auth.users is not writable through that connection: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */
import { Client } from "pg";
import dotenv from "dotenv";
import path from "node:path";
import { planPurge, TEST_EMAIL_DOMAIN, type PurgeMode, type PurgePlan } from "./lib/test-data-core";
import { credentialStoragePath, deletePlanned, hasTestFlagColumns, loadSnapshot } from "./lib/test-data-db";

dotenv.config({ path: path.resolve(__dirname, "../.env.local"), quiet: true });

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function adminClient() {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function main() {
  const args = process.argv.slice(2);
  const mode: PurgeMode = args.includes("--test-data") ? "test-data" : "demo";
  const apply = args.includes("--apply") || args.includes("--execute");
  const confirmPhrase = mode === "demo" ? "PURGE-DEMO-ACCOUNTS" : "PURGE-TEST-DATA";
  const confirm = argValue(args, "--confirm");
  const backupFile = argValue(args, "--backup-file");

  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DIRECT_URL or DATABASE_URL must be set.");
    process.exit(1);
  }
  if (apply && confirm !== confirmPhrase) {
    console.error("--apply requires --confirm " + confirmPhrase);
    process.exit(1);
  }
  if (apply && !backupFile) {
    console.error("--apply requires --backup-file <path to verified pg_dump taken just before>.");
    process.exit(1);
  }
  if (apply && backupFile) {
    const fs = await import("node:fs");
    if (!fs.existsSync(backupFile)) {
      console.error("Backup file not found: " + backupFile);
      process.exit(1);
    }
  }

  const db = new Client({ connectionString });
  await db.connect();
  console.log(apply ? "MODE: APPLY" : "MODE: DRY RUN (no changes)");
  console.log(mode === "demo" ? "TARGET: the 6 demo accounts" : "TARGET: all test data (is_test = true, @" + TEST_EMAIL_DOMAIN + ")");

  try {
    const withFlags = await hasTestFlagColumns(db);
    if (mode === "test-data" && !withFlags) {
      throw new Error("is_test columns are missing. Apply migration 2_test_flags first (prisma migrate deploy).");
    }
    await db.query("BEGIN");
    const { snap, authReadable } = await loadSnapshot(db, withFlags);
    await db.query("ROLLBACK");

    const haveAdmin = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!authReadable) {
      if (!haveAdmin && apply) {
        throw new Error("Cannot read auth.users through this connection and no Supabase admin credentials are set.");
      }
      if (!haveAdmin) {
        console.log("  Note: auth users not checked (auth.users not readable and NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY unset).");
      } else {
      const supabase = await adminClient();
      for (let page = 1; ; page++) {
        const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        for (const u of data.users) snap.authUsers.push({ id: u.id, email: u.email ?? "" });
        if (data.users.length < 1000) break;
      }
      }
    }

    const plan: PurgePlan = planPurge(mode, snap);
    const emailOf = (ids: string[], rows: { id: string; email: string }[]) =>
      rows.filter((r) => ids.includes(r.id)).map((r) => r.email || "(no email)");

    console.log("Rows that would be deleted:");
    console.log("  messages:        " + plan.messageIds.length);
    console.log("  reviews:         " + plan.reviewIds.length);
    console.log("  applications:    " + plan.applicationIds.length);
    console.log("    of which by profiles outside the purge set, on jobs being deleted: " + plan.notes.outsideApplicationsOnDeletedJobs);
    console.log("  reviews involving profiles outside the purge set: " + plan.notes.outsideReviewsDeleted);
    console.log("  credentials:     " + plan.credentialIds.length + " (storage files: " + plan.credentialFiles.length + ")");
    console.log("  job_postings:    " + plan.jobIds.length);
    console.log("  worker_profiles: " + plan.workerIds.length, emailOf(plan.workerIds, snap.workers));
    console.log("  clinic_profiles: " + plan.clinicIds.length, emailOf(plan.clinicIds, snap.clinics));
    console.log("  Supabase auth users: " + plan.authUsers.length, plan.authUsers.map((u) => u.email));

    if (!apply) {
      console.log("Dry run complete. Nothing was changed.");
      return;
    }

    // Can this connection delete auth users directly (same transaction)?
    let authWritable = false;
    if (authReadable) {
      const p = await db.query<{ ok: boolean }>("SELECT has_table_privilege('auth.users', 'DELETE') AS ok");
      authWritable = p.rows[0]?.ok === true;
    }
    if (!authWritable && !haveAdmin && plan.authUsers.length > 0) {
      throw new Error("Refusing to apply: auth users cannot be deleted (auth.users not writable and no Supabase admin credentials).");
    }

    await db.query("BEGIN");
    // Re-plan inside the transaction so the delete matches the current state.
    const fresh = await loadSnapshot(db, withFlags);
    if (!authReadable) fresh.snap.authUsers = snap.authUsers;
    const live = planPurge(mode, fresh.snap);
    await deletePlanned(db, live);
    const authIds = live.authUsers.map((u) => u.id);
    if (authWritable && authIds.length > 0) {
      const res = await db.query("DELETE FROM auth.users WHERE id::text = ANY($1::text[])", [authIds]);
      console.log("  deleted Supabase auth users (same transaction): " + res.rowCount);
    }
    await db.query("COMMIT");
    console.log("Database changes committed.");

    if (!authWritable && authIds.length > 0) {
      const supabase = await adminClient();
      for (const u of live.authUsers) {
        const { error } = await supabase.auth.admin.deleteUser(u.id);
        console.log(error ? "  FAILED to delete auth user " + u.email + ": " + error.message : "  deleted auth user " + u.email);
      }
    }

    const files = live.credentialFiles.map(credentialStoragePath).filter((f): f is string => !!f);
    if (files.length > 0 && haveAdmin) {
      const supabase = await adminClient();
      const { error } = await supabase.storage.from("credentials").remove(files);
      console.log(error ? "  FAILED to remove credential files: " + error.message : "  removed credential storage files: " + files.length);
    } else if (files.length > 0) {
      console.log("  credential storage files not removed (no Supabase admin credentials): " + files.length);
    }
    console.log("Purge complete. Re-run without --apply to confirm zero matches.");
  } catch (err) {
    await db.query("ROLLBACK").catch(() => {});
    console.error("Purge failed; any open database transaction was rolled back.", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main();
