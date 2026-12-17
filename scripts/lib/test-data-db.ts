/** Database helpers for the purge and test-data scripts (pg, not Prisma). */
import type { Client } from "pg";
import type { Snapshot } from "./test-data-core";

export async function hasTestFlagColumns(db: Client): Promise<boolean> {
  const res = await db.query<{ n: string }>(
    "SELECT count(*)::text AS n FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'is_test'",
  );
  return Number(res.rows[0].n) >= 7;
}

/** Load every row the purge planner needs. Reads auth.users when the connection may (direct DB URL). */
export async function loadSnapshot(db: Client, withFlags: boolean): Promise<{ snap: Snapshot; authReadable: boolean }> {
  const f = (col = "is_test") => (withFlags ? col : "false");
  const workers = await db.query('SELECT id, email, auth_user_id AS "authUserId", ' + f() + ' AS "isTest" FROM worker_profiles');
  const clinics = await db.query('SELECT id, email, auth_user_id AS "authUserId", ' + f() + ' AS "isTest" FROM clinic_profiles');
  const jobs = await db.query('SELECT id, "clinicId", ' + f() + ' AS "isTest" FROM job_postings');
  const applications = await db.query('SELECT id, "jobId", "workerId", ' + f() + ' AS "isTest" FROM applications');
  const messages = await db.query('SELECT id, "applicationId", ' + f() + ' AS "isTest" FROM messages');
  const credentials = await db.query('SELECT id, "workerId", "fileUrl", ' + f() + ' AS "isTest" FROM credentials');
  const reviews = await db.query(
    'SELECT id, "jobId", "fromWorkerId", "toWorkerId", "fromClinicId", "toClinicId", ' + f() + ' AS "isTest" FROM reviews',
  );
  let authUsers: Snapshot["authUsers"] = [];
  let authReadable = false;
  try {
    const r = await db.query<{ id: string; email: string | null }>("SELECT id::text AS id, email FROM auth.users");
    authUsers = r.rows.map((u) => ({ id: u.id, email: u.email ?? "" }));
    authReadable = true;
  } catch {
    authReadable = false;
  }
  return {
    snap: {
      workers: workers.rows,
      clinics: clinics.rows,
      jobs: jobs.rows,
      applications: applications.rows,
      messages: messages.rows,
      credentials: credentials.rows,
      reviews: reviews.rows,
      authUsers,
    },
    authReadable,
  };
}

/** Delete planned rows in foreign-key-safe order. Caller owns the transaction. */
export async function deletePlanned(
  db: Client,
  plan: { messageIds: string[]; reviewIds: string[]; applicationIds: string[]; credentialIds: string[]; jobIds: string[]; workerIds: string[]; clinicIds: string[] },
  log: (s: string) => void = console.log,
): Promise<void> {
  const del = async (label: string, table: string, ids: string[]) => {
    const res = await db.query("DELETE FROM " + table + " WHERE id = ANY($1::text[])", [ids]);
    log("  deleted " + label + ": " + res.rowCount);
  };
  await del("messages", "messages", plan.messageIds);
  await del("reviews", "reviews", plan.reviewIds);
  await del("applications", "applications", plan.applicationIds);
  await del("credentials", "credentials", plan.credentialIds);
  await del("job_postings", "job_postings", plan.jobIds);
  await del("worker_profiles", "worker_profiles", plan.workerIds);
  await del("clinic_profiles", "clinic_profiles", plan.clinicIds);
}

/** Storage object path from a credentials.fileUrl value (path or legacy public URL). */
export function credentialStoragePath(fileUrl: string | null | undefined): string | null {
  if (!fileUrl) return null;
  if (!fileUrl.includes("://")) return fileUrl;
  const marker = "/credentials/";
  const idx = fileUrl.indexOf(marker);
  if (idx === -1) return null;
  return fileUrl.slice(idx + marker.length).split("?")[0] || null;
}
