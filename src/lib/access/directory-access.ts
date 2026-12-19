import type { SessionRole } from "@/lib/auth/session";

export type DirectoryViewer = {
  signedIn: boolean;
  isAdmin: boolean;
  role: SessionRole | null;
  profileId: string | null;
  /** True when the signed-in clinic has paid Premium or an active Premium trial. */
  clinicHasActiveSubscription: boolean;
};

export const SIGNED_OUT_VIEWER: DirectoryViewer = {
  signedIn: false,
  isAdmin: false,
  role: null,
  profileId: null,
  clinicHasActiveSubscription: false,
};

export function canViewJobListings(viewer: DirectoryViewer): boolean {
  return viewer.signedIn;
}

export function canViewFullClinicDetails(viewer: DirectoryViewer): boolean {
  return viewer.signedIn;
}

/** Full worker profiles: admins, a worker viewing their own profile, or a subscribed clinic. */
export function canViewFullWorkerProfile(viewer: DirectoryViewer, workerId: string): boolean {
  if (!viewer.signedIn) return false;
  if (viewer.isAdmin) return true;
  if (viewer.role === "worker" && viewer.profileId === workerId) return true;
  if (viewer.role === "clinic" && viewer.clinicHasActiveSubscription) return true;
  return false;
}

export function canViewAnyFullWorkerProfiles(viewer: DirectoryViewer): boolean {
  if (!viewer.signedIn) return false;
  if (viewer.isAdmin) return true;
  if (viewer.role === "clinic" && viewer.clinicHasActiveSubscription) return true;
  return false;
}

export type WorkerDirectoryPrompt = "sign-in" | "subscribe" | "worker-limited" | null;

export function workerDirectoryPrompt(viewer: DirectoryViewer): WorkerDirectoryPrompt {
  if (!viewer.signedIn) return "sign-in";
  if (canViewAnyFullWorkerProfiles(viewer)) return null;
  if (viewer.role === "clinic") return "subscribe";
  if (viewer.role === "worker") return "worker-limited";
  return "sign-in";
}
