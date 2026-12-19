import { test } from "node:test";
import assert from "node:assert/strict";
import { formatRelativePostedTime } from "@/lib/jobs/posted-time";

const now = new Date("2026-12-19T18:00:00.000Z");

function ago(ms: number): Date {
  return new Date(now.getTime() - ms);
}

test("relative posted time covers minutes, hours, days, weeks, and older dates", () => {
  assert.equal(formatRelativePostedTime(ago(10_000), now), "Just now");
  assert.equal(formatRelativePostedTime(ago(15 * 60_000), now), "15m ago");
  assert.equal(formatRelativePostedTime(ago(60 * 60_000), now), "1 hour ago");
  assert.equal(formatRelativePostedTime(ago(3 * 60 * 60_000), now), "3 hours ago");
  assert.equal(formatRelativePostedTime(ago(24 * 60 * 60_000), now), "1 day ago");
  assert.equal(formatRelativePostedTime(ago(2 * 24 * 60 * 60_000), now), "2 days ago");
  assert.equal(formatRelativePostedTime(ago(7 * 24 * 60 * 60_000), now), "1 week ago");
  assert.equal(formatRelativePostedTime(ago(14 * 24 * 60 * 60_000), now), "2 weeks ago");
  assert.equal(
    formatRelativePostedTime(new Date("2026-11-13T16:00:00.000Z"), now),
    "Nov 13, 2026",
  );
});

test("relative posted time accepts ISO strings and treats future timestamps as just now", () => {
  assert.equal(formatRelativePostedTime("2026-12-19T17:50:00.000Z", now), "10m ago");
  assert.equal(formatRelativePostedTime(new Date(now.getTime() + 5_000), now), "Just now");
  assert.equal(formatRelativePostedTime("not-a-date", now), "");
});
