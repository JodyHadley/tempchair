import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applicationGuardError,
  expiredOpenJobsWhere,
  isExpiredOpenJob,
  isJobExpired,
  isPublicOpenJob,
  publicOpenJobsWhere,
  selectPublicOpenJobs,
} from "@/lib/jobs/expiration";

// Dec 19, 2026 11:00 AM in America/Boise (MST, UTC-7)
const now = new Date("2026-12-19T18:00:00.000Z");

function job(overrides: {
  id?: string;
  status?: string;
  expiresAt?: Date | null;
  endDate?: Date;
} = {}) {
  return {
    id: "job",
    status: "open",
    expiresAt: new Date("2026-12-25T15:00:00.000Z"),
    endDate: new Date("2026-12-25T00:00:00.000Z"),
    ...overrides,
  };
}

test("expiresAt in the past expires a job, future expiresAt does not", () => {
  assert.equal(isJobExpired(job({ expiresAt: new Date("2026-12-13T15:00:00.000Z") }), now), true);
  assert.equal(isJobExpired(job({ expiresAt: new Date("2026-12-25T15:00:00.000Z") }), now), false);
});

test("endDate today stays active through the end of the day, yesterday is expired", () => {
  assert.equal(
    isJobExpired(job({ expiresAt: null, endDate: new Date("2026-12-19T00:00:00.000Z") }), now),
    false,
  );
  assert.equal(
    isJobExpired(job({ expiresAt: null, endDate: new Date("2026-12-18T00:00:00.000Z") }), now),
    true,
  );
});

test("date-only expiresAt copied from endDate stays active on that calendar day", () => {
  assert.equal(
    isJobExpired(
      job({
        expiresAt: new Date("2026-12-19T00:00:00.000Z"),
        endDate: new Date("2026-12-19T00:00:00.000Z"),
      }),
      now,
    ),
    false,
  );
  assert.equal(
    isJobExpired(
      job({
        expiresAt: new Date("2026-12-18T00:00:00.000Z"),
        endDate: new Date("2026-12-20T00:00:00.000Z"),
      }),
      now,
    ),
    true,
  );
});

test("null expiresAt relies on endDate only", () => {
  assert.equal(
    isJobExpired(job({ expiresAt: null, endDate: new Date("2026-12-21T00:00:00.000Z") }), now),
    false,
  );
  assert.equal(
    isJobExpired(job({ expiresAt: null, endDate: new Date("2026-12-10T00:00:00.000Z") }), now),
    true,
  );
});

test("filled, completed, and cancelled jobs are not treated as expired open listings", () => {
  const past = {
    expiresAt: new Date("2026-12-01T00:00:00.000Z"),
    endDate: new Date("2026-12-01T00:00:00.000Z"),
  };
  for (const status of ["filled", "completed", "cancelled"] as const) {
    const row = job({ status, ...past });
    assert.equal(isJobExpired(row, now), true);
    assert.equal(isExpiredOpenJob(row, now), false);
    assert.equal(isPublicOpenJob(row, now), false);
  }
});

test("Boise evening still counts as the same calendar day for endDate", () => {
  // Dec 19, 2026 8:00 PM in America/Boise is Dec 20 03:00 UTC
  const boiseEvening = new Date("2026-12-20T03:00:00.000Z");
  assert.equal(
    isJobExpired(job({ expiresAt: null, endDate: new Date("2026-12-19T00:00:00.000Z") }), boiseEvening),
    false,
  );
  assert.equal(
    isJobExpired(job({ expiresAt: null, endDate: new Date("2026-12-18T00:00:00.000Z") }), boiseEvening),
    true,
  );
});

test("public job queries keep live open jobs and drop expired or closed ones", () => {
  const selected = selectPublicOpenJobs(
    [
      job({ id: "live" }),
      job({
        id: "today",
        expiresAt: new Date("2026-12-19T00:00:00.000Z"),
        endDate: new Date("2026-12-19T00:00:00.000Z"),
      }),
      job({
        id: "expires",
        expiresAt: new Date("2026-12-13T12:00:00.000Z"),
        endDate: new Date("2026-12-17T00:00:00.000Z"),
      }),
      job({
        id: "ended",
        expiresAt: null,
        endDate: new Date("2026-12-17T00:00:00.000Z"),
      }),
      job({ id: "filled", status: "filled" }),
    ],
    now,
  );
  assert.deepEqual(
    selected.map((row) => row.id),
    ["live", "today"],
  );

  const where = publicOpenJobsWhere(now);
  assert.equal(where.status, "open");
  assert.equal(where.endDate.gte.toISOString(), "2026-12-19T00:00:00.000Z");
  assert.deepEqual(where.OR[0], { expiresAt: null });
  const futureExpires = where.OR[1]?.expiresAt;
  assert.ok(futureExpires && "gt" in futureExpires);
  assert.equal(futureExpires.gt.toISOString(), now.toISOString());
  const todayExpires = where.OR[2]?.expiresAt;
  assert.ok(todayExpires instanceof Date);
  assert.equal(todayExpires.toISOString(), "2026-12-19T00:00:00.000Z");

  const expiredWhere = expiredOpenJobsWhere(now);
  assert.equal(expiredWhere.status, "open");
  const endedBeforeToday = expiredWhere.OR[0]?.endDate;
  assert.ok(endedBeforeToday && "lt" in endedBeforeToday);
  assert.equal(endedBeforeToday.lt.toISOString(), "2026-12-19T00:00:00.000Z");
});

test("server-side application guard rejects expired and closed jobs", () => {
  assert.equal(applicationGuardError(job(), now), null);
  assert.equal(
    applicationGuardError(
      job({
        expiresAt: new Date("2026-12-13T12:00:00.000Z"),
        endDate: new Date("2026-12-17T00:00:00.000Z"),
      }),
      now,
    ),
    "This position is no longer accepting applications.",
  );
  assert.equal(
    applicationGuardError(job({ expiresAt: null, endDate: new Date("2026-12-18T00:00:00.000Z") }), now),
    "This position is no longer accepting applications.",
  );
  assert.equal(
    applicationGuardError(job({ status: "filled" }), now),
    "This position is no longer accepting applications.",
  );
  assert.equal(
    applicationGuardError(null, now),
    "This position is no longer accepting applications.",
  );
  assert.equal(
    applicationGuardError(
      job({ expiresAt: null, endDate: new Date("2026-12-19T00:00:00.000Z") }),
      now,
    ),
    null,
  );
});

test("public job queries and apply flow use the shared expiration helpers", () => {
  const queries = readFileSync(new URL("../src/lib/db/queries.ts", import.meta.url), "utf8");
  const actions = readFileSync(new URL("../src/lib/db/actions.ts", import.meta.url), "utf8");
  const match = readFileSync(new URL("../src/lib/email/match.ts", import.meta.url), "utf8");

  assert.match(queries, /publicOpenJobsWhere\(now\)/);
  assert.match(queries, /selectPublicOpenJobs\(jobs, now\)/);
  assert.match(actions, /applicationGuardError\(job\)/);
  assert.match(actions, /expiredOpenJobsWhere\(now\)/);
  assert.match(match, /isPublicOpenJob\(job, now\)/);
});
