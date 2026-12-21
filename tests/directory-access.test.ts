import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canViewAnyFullWorkerProfiles,
  canViewFullClinicDetails,
  canViewFullWorkerProfile,
  canViewJobListings,
  SIGNED_OUT_VIEWER,
  workerDirectoryPrompt,
  type DirectoryViewer,
} from "@/lib/access/directory-access";
import { clinicHasActivePremiumAccess } from "@/lib/billing/clinic-subscription";
import {
  payloadHasRestrictedKeys,
  RESTRICTED_CLINIC_FIELDS,
  RESTRICTED_JOB_FIELDS,
  RESTRICTED_WORKER_FIELDS,
  serializeClinicForViewer,
  serializeJobsForViewer,
  serializeWorkerForViewer,
  type ClinicFullRecord,
  type JobDirectoryRecord,
  type WorkerFullRecord,
} from "@/lib/access/directory-serialize";
import {
  clinicDetailResponse,
  clinicsListResponse,
  jobDetailResponse,
  jobsListResponse,
  workerDetailResponse,
  workersListResponse,
} from "@/lib/access/directory-responses";
import { safeReturnPath, signInHref } from "@/lib/auth/safe-return-path";

const worker: WorkerFullRecord = {
  id: "worker-1",
  firstName: "Sarah",
  lastName: "Johnson",
  initials: "SJ",
  specialty: "Hygienist",
  location: "Boise, ID",
  bio: "Experienced hygienist",
  experience: "8 years",
  rating: 4.9,
  reviewCount: 12,
  certifications: ["RDH", "Local Anesthesia"],
  availability: "Weekdays",
  hourlyRate: "$55/hr",
};

const otherWorker: WorkerFullRecord = {
  ...worker,
  id: "worker-2",
  firstName: "Michael",
  lastName: "Chen",
  initials: "MC",
};

const clinic: ClinicFullRecord = {
  id: "clinic-1",
  name: "Boise Family Dentistry",
  initials: "BF",
  location: "Boise, ID",
  address: "1234 Main St, Boise, ID 83702",
  latitude: 43.615,
  longitude: -116.2023,
  phone: "(208) 555-0101",
  description: "Family practice",
  website: "https://example.com",
  logoUrl: "/logo.png",
  rating: 4.8,
  reviewCount: 18,
  claimed: true,
};

const job: JobDirectoryRecord = {
  id: "job-1",
  title: "Dental Hygienist",
  type: "Hygienist",
  dates: "Jan 5–9",
  startDate: "2026-01-05T00:00:00.000Z",
  endDate: "2026-01-09T00:00:00.000Z",
  hours: "8-5",
  rate: "$55/hr",
  description: "Temp hygiene shift",
  posted: "2 days ago",
  createdAt: "2026-01-01T00:00:00.000Z",
  clinic: { name: "Boise Family Dentistry", location: "Boise, ID", rating: 4.8, reviewCount: 18 },
};

function viewer(partial: Partial<DirectoryViewer>): DirectoryViewer {
  return { ...SIGNED_OUT_VIEWER, signedIn: true, ...partial };
}

const signedOut = SIGNED_OUT_VIEWER;
const signedInWorker = viewer({ role: "worker", profileId: "worker-1" });
const unpaidClinic = viewer({ role: "clinic", profileId: "clinic-1", clinicHasActiveSubscription: false });
const paidClinic = viewer({ role: "clinic", profileId: "clinic-paid", clinicHasActiveSubscription: true });
const admin = viewer({ role: "admin", isAdmin: true, profileId: null });

test("unauthenticated visitors cannot view job listings or details", () => {
  assert.equal(canViewJobListings(signedOut), false);
  const list = jobsListResponse(signedOut, [job]);
  assert.equal(list.status, 401);
  assert.equal(list.body.jobs, undefined);
  assert.deepEqual(payloadHasRestrictedKeys(list.body, RESTRICTED_JOB_FIELDS), []);
  const detail = jobDetailResponse(signedOut, job);
  assert.equal(detail.status, 401);
  assert.equal(detail.body.job, undefined);
  assert.equal(JSON.stringify(detail.body).includes("Dental Hygienist"), false);
});

test("unauthenticated visitors see clinic names only", () => {
  assert.equal(canViewFullClinicDetails(signedOut), false);
  const serialized = serializeClinicForViewer(clinic, signedOut);
  assert.deepEqual(serialized, { access: "names", id: "clinic-1", name: "Boise Family Dentistry" });
  const list = clinicsListResponse(signedOut, [clinic]);
  assert.equal(list.body.access, "names");
  assert.equal(list.body.prompt, "sign-in");
  assert.deepEqual(payloadHasRestrictedKeys(list.body, RESTRICTED_CLINIC_FIELDS), []);
  const detail = clinicDetailResponse(signedOut, clinic);
  assert.deepEqual(payloadHasRestrictedKeys(detail.body, RESTRICTED_CLINIC_FIELDS), []);
  assert.equal(JSON.stringify(detail.body).includes("1234 Main St"), false);
  assert.equal(JSON.stringify(detail.body).includes("43.615"), false);
  assert.equal(JSON.stringify(detail.body).includes("-116.2023"), false);
});

test("unauthenticated visitors see worker names only", () => {
  const serialized = serializeWorkerForViewer(worker, signedOut);
  assert.deepEqual(serialized, {
    access: "names",
    id: "worker-1",
    firstName: "Sarah",
    lastName: "Johnson",
  });
  const list = workersListResponse(signedOut, [worker]);
  assert.equal(list.body.access, "names");
  assert.equal(list.body.prompt, "sign-in");
  assert.deepEqual(payloadHasRestrictedKeys(list.body, RESTRICTED_WORKER_FIELDS), []);
  const detail = workerDetailResponse(signedOut, worker);
  assert.deepEqual(payloadHasRestrictedKeys(detail.body, RESTRICTED_WORKER_FIELDS), []);
  assert.equal(JSON.stringify(detail.body).includes("$55/hr"), false);
  assert.equal(JSON.stringify(detail.body).includes("Experienced hygienist"), false);
});

test("authenticated workers can see jobs and full clinic details", () => {
  assert.equal(canViewJobListings(signedInWorker), true);
  assert.equal(canViewFullClinicDetails(signedInWorker), true);
  const jobs = jobsListResponse(signedInWorker, [job]);
  assert.equal(jobs.status, 200);
  assert.equal((jobs.body.jobs as JobDirectoryRecord[])[0]?.title, "Dental Hygienist");
  const clinics = clinicsListResponse(signedInWorker, [clinic]);
  assert.equal(clinics.body.access, "full");
  const first = (clinics.body.clinics as ClinicFullRecord[])[0];
  assert.equal(first?.address, clinic.address);
  assert.equal(first?.latitude, clinic.latitude);
  assert.equal(first?.longitude, clinic.longitude);
  assert.equal(first?.phone, clinic.phone);
});

test("authenticated workers cannot see other workers' full profiles", () => {
  assert.equal(canViewFullWorkerProfile(signedInWorker, "worker-1"), true);
  assert.equal(canViewFullWorkerProfile(signedInWorker, "worker-2"), false);
  assert.equal(canViewAnyFullWorkerProfiles(signedInWorker), false);
  assert.equal(workerDirectoryPrompt(signedInWorker), "worker-limited");

  const own = serializeWorkerForViewer(worker, signedInWorker);
  assert.equal(own.access, "full");
  const other = serializeWorkerForViewer(otherWorker, signedInWorker);
  assert.equal(other.access, "names");
  assert.deepEqual(payloadHasRestrictedKeys(other, RESTRICTED_WORKER_FIELDS), []);

  const list = workersListResponse(signedInWorker, [worker, otherWorker]);
  assert.equal(list.body.access, "mixed");
  const rows = list.body.workers as Array<{ id: string; access: string; bio?: string }>;
  assert.equal(rows.find((row) => row.id === "worker-1")?.access, "full");
  assert.equal(rows.find((row) => row.id === "worker-2")?.bio, undefined);
});

test("authenticated unpaid clinics see worker names only plus an upgrade prompt", () => {
  assert.equal(canViewAnyFullWorkerProfiles(unpaidClinic), false);
  assert.equal(workerDirectoryPrompt(unpaidClinic), "subscribe");
  const list = workersListResponse(unpaidClinic, [worker]);
  assert.equal(list.body.access, "names");
  assert.equal(list.body.prompt, "subscribe");
  assert.deepEqual(payloadHasRestrictedKeys(list.body, RESTRICTED_WORKER_FIELDS), []);
  const detail = workerDetailResponse(unpaidClinic, worker);
  assert.equal(detail.body.access, "names");
  assert.deepEqual(payloadHasRestrictedKeys(detail.body, RESTRICTED_WORKER_FIELDS), []);
});

test("authenticated paid clinics and admins see full worker profiles", () => {
  assert.equal(canViewAnyFullWorkerProfiles(paidClinic), true);
  assert.equal(canViewAnyFullWorkerProfiles(admin), true);
  assert.equal(workerDirectoryPrompt(paidClinic), null);
  assert.equal(workerDirectoryPrompt(admin), null);

  const paidList = workersListResponse(paidClinic, [worker]);
  assert.equal(paidList.body.access, "full");
  const paidWorker = (paidList.body.workers as WorkerFullRecord[])[0];
  assert.equal(paidWorker?.bio, worker.bio);
  assert.equal(paidWorker?.hourlyRate, worker.hourlyRate);
  assert.deepEqual(paidWorker?.certifications, worker.certifications);

  const adminDetail = workerDetailResponse(admin, worker);
  assert.equal(adminDetail.body.access, "full");
  assert.equal((adminDetail.body.worker as WorkerFullRecord).availability, "Weekdays");
});

test("clinic premium access requires paid tier or an unexpired trial", () => {
  const now = new Date("2026-12-19T00:00:00.000Z");
  assert.equal(clinicHasActivePremiumAccess(null, now), false);
  assert.equal(
    clinicHasActivePremiumAccess({ premiumTier: false, premiumTrialEndsAt: null }, now),
    false,
  );
  assert.equal(
    clinicHasActivePremiumAccess(
      { premiumTier: false, premiumTrialEndsAt: "2026-12-01T00:00:00.000Z" },
      now,
    ),
    false,
  );
  assert.equal(
    clinicHasActivePremiumAccess(
      { premiumTier: false, premiumTrialEndsAt: "2027-01-01T00:00:00.000Z" },
      now,
    ),
    true,
  );
  assert.equal(
    clinicHasActivePremiumAccess({ premiumTier: true, premiumTrialEndsAt: null }, now),
    true,
  );
});

test("safe return paths reject open redirects", () => {
  assert.equal(safeReturnPath("/jobs"), "/jobs");
  assert.equal(safeReturnPath("/workers/worker-1"), "/workers/worker-1");
  assert.equal(safeReturnPath("https://evil.example"), "/dashboard");
  assert.equal(safeReturnPath("//evil.example"), "/dashboard");
  assert.equal(safeReturnPath("/admin"), "/dashboard");
  assert.equal(signInHref("/jobs"), "/sign-in?next=%2Fjobs");
});

test("serializeJobsForViewer returns null when signed out so callers cannot leak listings", () => {
  assert.equal(serializeJobsForViewer([job], signedOut), null);
  assert.equal(serializeJobsForViewer([job], signedInWorker)?.[0]?.description, job.description);
});
