import {
  canViewFullClinicDetails,
  canViewFullWorkerProfile,
  canViewJobListings,
  type DirectoryViewer,
} from "@/lib/access/directory-access";

export const RESTRICTED_WORKER_FIELDS = [
  "email",
  "phone",
  "bio",
  "experience",
  "certifications",
  "credentials",
  "resume",
  "availability",
  "hourlyRate",
  "specialty",
  "location",
  "rating",
  "reviewCount",
  "authUserId",
  "unsubscribeToken",
  "license",
] as const;

export const RESTRICTED_CLINIC_FIELDS = [
  "email",
  "contactName",
  "location",
  "address",
  "latitude",
  "longitude",
  "phone",
  "website",
  "description",
  "logoUrl",
  "rating",
  "reviewCount",
  "jobs",
  "openJobs",
  "authUserId",
  "stripeCustomerId",
  "unsubscribeToken",
  "marketingOptIn",
  "marketingOptInAt",
  "unsubscribedAt",
] as const;

export const RESTRICTED_JOB_FIELDS = [
  "title",
  "type",
  "dates",
  "startDate",
  "endDate",
  "hours",
  "rate",
  "description",
  "clinic",
  "clinicId",
] as const;

export type WorkerNameRecord = {
  id: string;
  firstName: string;
  lastName: string;
};

export type WorkerFullRecord = WorkerNameRecord & {
  initials: string;
  specialty: string;
  location: string;
  bio: string;
  experience: string;
  rating: number;
  reviewCount: number;
  certifications: string[];
  availability: string;
  hourlyRate: string;
};

export type WorkerDirectoryItem =
  | ({ access: "names" } & WorkerNameRecord)
  | ({ access: "full" } & WorkerFullRecord);

export type ClinicNameRecord = {
  id: string;
  name: string;
};

export type ClinicFullRecord = ClinicNameRecord & {
  initials: string;
  location: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  description: string;
  website: string | null;
  logoUrl: string | null;
  rating: number;
  reviewCount: number;
  claimed: boolean;
};

export type ClinicDirectoryItem =
  | ({ access: "names" } & ClinicNameRecord)
  | ({ access: "full" } & ClinicFullRecord);

export type JobDirectoryRecord = {
  id: string;
  title: string;
  type: string;
  dates: string;
  startDate: string;
  endDate: string;
  hours: string;
  rate: string;
  description: string;
  posted: string;
  createdAt: string;
  clinic: {
    name: string;
    location: string;
    rating: number;
    reviewCount: number;
  };
};

function workerInitials(firstName: string, lastName: string, initials?: string): string {
  if (initials && initials.trim()) return initials;
  return `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase();
}

export function serializeWorkerForViewer(
  worker: WorkerFullRecord,
  viewer: DirectoryViewer,
): WorkerDirectoryItem {
  if (canViewFullWorkerProfile(viewer, worker.id)) {
    return {
      access: "full",
      id: worker.id,
      firstName: worker.firstName,
      lastName: worker.lastName,
      initials: workerInitials(worker.firstName, worker.lastName, worker.initials),
      specialty: worker.specialty,
      location: worker.location,
      bio: worker.bio,
      experience: worker.experience,
      rating: worker.rating,
      reviewCount: worker.reviewCount,
      certifications: worker.certifications,
      availability: worker.availability,
      hourlyRate: worker.hourlyRate,
    };
  }
  return {
    access: "names",
    id: worker.id,
    firstName: worker.firstName,
    lastName: worker.lastName,
  };
}

export function serializeClinicForViewer(
  clinic: ClinicFullRecord,
  viewer: DirectoryViewer,
): ClinicDirectoryItem {
  if (canViewFullClinicDetails(viewer)) {
    return {
      access: "full",
      id: clinic.id,
      name: clinic.name,
      initials: clinic.initials,
      location: clinic.location,
      address: clinic.address,
      latitude: clinic.latitude,
      longitude: clinic.longitude,
      phone: clinic.phone,
      description: clinic.description,
      website: clinic.website,
      logoUrl: clinic.logoUrl,
      rating: clinic.rating,
      reviewCount: clinic.reviewCount,
      claimed: clinic.claimed,
    };
  }
  return {
    access: "names",
    id: clinic.id,
    name: clinic.name,
  };
}

export function serializeJobsForViewer(
  jobs: JobDirectoryRecord[],
  viewer: DirectoryViewer,
): JobDirectoryRecord[] | null {
  if (!canViewJobListings(viewer)) return null;
  return jobs.map((job) => ({
    id: job.id,
    title: job.title,
    type: job.type,
    dates: job.dates,
    startDate: job.startDate,
    endDate: job.endDate,
    hours: job.hours,
    rate: job.rate,
    description: job.description,
    posted: job.posted,
    createdAt: job.createdAt,
    clinic: {
      name: job.clinic.name,
      location: job.clinic.location,
      rating: job.clinic.rating,
      reviewCount: job.clinic.reviewCount,
    },
  }));
}

export function payloadHasRestrictedKeys(
  payload: unknown,
  restricted: readonly string[],
): string[] {
  const found = new Set<string>();
  const visit = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (restricted.includes(key)) found.add(key);
      visit(child);
    }
  };
  visit(payload);
  return [...found];
}
