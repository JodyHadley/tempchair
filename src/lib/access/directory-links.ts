/** Worker profile pages live at /workers/[id]. */
export function workerProfilePath(workerId: string): string {
  return `/workers/${workerId}`;
}

/** Clinic profile pages live at /clinics/[id]. */
export function clinicProfilePath(clinicId: string): string {
  return `/clinics/${clinicId}`;
}

/**
 * Job listings are members-only. Signed-out visitors must not call /api/jobs.
 * The clinics directory does not need job data at all.
 */
export function shouldFetchDirectoryJobs(input: {
  signedIn: boolean;
  needed: boolean;
}): boolean {
  return input.signedIn && input.needed;
}

export function clinicsPageShouldFetchJobs(signedIn: boolean): boolean {
  return shouldFetchDirectoryJobs({ signedIn, needed: false });
}
