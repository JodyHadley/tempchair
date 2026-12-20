import {
  canViewFullClinicDetails,
  canViewJobListings,
  canViewAnyFullWorkerProfiles,
  workerDirectoryPrompt,
  type DirectoryViewer,
} from "@/lib/access/directory-access";
import {
  serializeClinicForViewer,
  serializeJobsForViewer,
  serializeWorkerForViewer,
  type ClinicFullRecord,
  type JobDirectoryRecord,
  type WorkerFullRecord,
} from "@/lib/access/directory-serialize";

export type DirectoryApiResult = {
  status: number;
  body: Record<string, unknown>;
};

export function jobsListResponse(
  viewer: DirectoryViewer,
  jobs: JobDirectoryRecord[],
): DirectoryApiResult {
  const serialized = serializeJobsForViewer(jobs, viewer);
  if (!serialized) {
    return {
      status: 401,
      body: {
        error: "Sign in or create an account to view job listings.",
        code: "auth_required",
      },
    };
  }
  return { status: 200, body: { access: "full", jobs: serialized } };
}

export function jobDetailResponse(
  viewer: DirectoryViewer,
  job: JobDirectoryRecord | null,
): DirectoryApiResult {
  if (!canViewJobListings(viewer)) {
    return {
      status: 401,
      body: {
        error: "Sign in or create an account to view job details.",
        code: "auth_required",
      },
    };
  }
  if (!job) {
    return { status: 404, body: { error: "Job not found.", code: "not_found" } };
  }
  const serialized = serializeJobsForViewer([job], viewer);
  return { status: 200, body: { access: "full", job: serialized?.[0] ?? null } };
}

export function workersListResponse(
  viewer: DirectoryViewer,
  workers: WorkerFullRecord[],
): DirectoryApiResult {
  const serialized = workers.map((worker) => serializeWorkerForViewer(worker, viewer));
  const access =
    serialized.length === 0
      ? canViewAnyFullWorkerProfiles(viewer)
        ? "full"
        : "names"
      : serialized.every((worker) => worker.access === "full")
        ? "full"
        : serialized.some((worker) => worker.access === "full")
          ? "mixed"
          : "names";
  return {
    status: 200,
    body: {
      access,
      prompt: workerDirectoryPrompt(viewer),
      workers: serialized,
    },
  };
}

export function workerDetailResponse(
  viewer: DirectoryViewer,
  worker: WorkerFullRecord | null,
): DirectoryApiResult {
  if (!worker) {
    return { status: 404, body: { error: "Dental professional not found.", code: "not_found" } };
  }
  const serialized = serializeWorkerForViewer(worker, viewer);
  return {
    status: 200,
    body: {
      access: serialized.access,
      prompt: serialized.access === "full" ? null : workerDirectoryPrompt(viewer),
      worker: serialized,
    },
  };
}

export function clinicsListResponse(
  viewer: DirectoryViewer,
  clinics: ClinicFullRecord[],
): DirectoryApiResult {
  return {
    status: 200,
    body: {
      access: canViewFullClinicDetails(viewer) ? "full" : "names",
      prompt: canViewFullClinicDetails(viewer) ? null : "sign-in",
      clinics: clinics.map((clinic) => serializeClinicForViewer(clinic, viewer)),
    },
  };
}

export function clinicDetailResponse(
  viewer: DirectoryViewer,
  clinic: ClinicFullRecord | null,
): DirectoryApiResult {
  if (!clinic) {
    return { status: 404, body: { error: "Clinic not found.", code: "not_found" } };
  }
  const serialized = serializeClinicForViewer(clinic, viewer);
  return {
    status: 200,
    body: {
      access: serialized.access,
      prompt: serialized.access === "full" ? null : "sign-in",
      clinic: serialized,
    },
  };
}
