import "server-only";

import { prisma } from "@/lib/db/prisma";
import { publicOpenJobsWhere, selectPublicOpenJobs } from "@/lib/jobs/expiration";
import {
  canViewAnyFullWorkerProfiles,
  canViewFullClinicDetails,
  canViewFullWorkerProfile,
  canViewJobListings,
  type DirectoryViewer,
} from "@/lib/access/directory-access";
import {
  serializeClinicForViewer,
  serializeJobsForViewer,
  serializeWorkerForViewer,
  type ClinicDirectoryItem,
  type ClinicFullRecord,
  type JobDirectoryRecord,
  type WorkerDirectoryItem,
  type WorkerFullRecord,
} from "@/lib/access/directory-serialize";

const WORKER_NAME_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
} as const;

const WORKER_FULL_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  initials: true,
  specialty: true,
  location: true,
  bio: true,
  experience: true,
  rating: true,
  reviewCount: true,
  certifications: true,
  availability: true,
  hourlyRate: true,
} as const;

const CLINIC_NAME_SELECT = {
  id: true,
  name: true,
} as const;

const CLINIC_FULL_SELECT = {
  id: true,
  name: true,
  initials: true,
  location: true,
  address: true,
  latitude: true,
  longitude: true,
  phone: true,
  description: true,
  website: true,
  logoUrl: true,
  rating: true,
  reviewCount: true,
  claimed: true,
} as const;

function toWorkerFull(row: {
  id: string;
  firstName: string;
  lastName: string;
  initials?: string;
  specialty?: string;
  location?: string;
  bio?: string;
  experience?: string;
  rating?: number;
  reviewCount?: number;
  certifications?: string[];
  availability?: string;
  hourlyRate?: string;
}): WorkerFullRecord {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    initials: row.initials ?? "",
    specialty: row.specialty ?? "",
    location: row.location ?? "",
    bio: row.bio ?? "",
    experience: row.experience ?? "",
    rating: row.rating ?? 0,
    reviewCount: row.reviewCount ?? 0,
    certifications: row.certifications ?? [],
    availability: row.availability ?? "",
    hourlyRate: row.hourlyRate ?? "",
  };
}

function toClinicFull(row: {
  id: string;
  name: string;
  initials?: string;
  location?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  phone?: string;
  description?: string;
  website?: string | null;
  logoUrl?: string | null;
  rating?: number;
  reviewCount?: number;
  claimed?: boolean;
}): ClinicFullRecord {
  return {
    id: row.id,
    name: row.name,
    initials: row.initials ?? "",
    location: row.location ?? "",
    address: row.address ?? "",
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    phone: row.phone ?? "",
    description: row.description ?? "",
    website: row.website ?? null,
    logoUrl: row.logoUrl ?? null,
    rating: row.rating ?? 0,
    reviewCount: row.reviewCount ?? 0,
    claimed: row.claimed ?? false,
  };
}

function toJobRecord(job: {
  id: string;
  title: string;
  type: string;
  dates: string;
  startDate: Date;
  endDate: Date;
  hours: string;
  rate: string;
  description: string;
  posted: string;
  createdAt: Date;
  clinic: { name: string; location: string; rating: number; reviewCount: number };
}): JobDirectoryRecord {
  return {
    id: job.id,
    title: job.title,
    type: job.type,
    dates: job.dates,
    startDate: job.startDate.toISOString(),
    endDate: job.endDate.toISOString(),
    hours: job.hours,
    rate: job.rate,
    description: job.description,
    posted: job.posted,
    createdAt: job.createdAt.toISOString(),
    clinic: {
      name: job.clinic.name,
      location: job.clinic.location,
      rating: job.clinic.rating,
      reviewCount: job.clinic.reviewCount,
    },
  };
}

export async function loadDirectoryWorkers(viewer: DirectoryViewer): Promise<WorkerDirectoryItem[]> {
  if (canViewAnyFullWorkerProfiles(viewer)) {
    const rows = await prisma.workerProfile.findMany({
      orderBy: { rating: "desc" },
      select: WORKER_FULL_SELECT,
    });
    return rows.map((row) => serializeWorkerForViewer(toWorkerFull(row), viewer));
  }

  const rows = await prisma.workerProfile.findMany({
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: WORKER_NAME_SELECT,
  });

  if (viewer.role === "worker" && viewer.profileId) {
    const own = await prisma.workerProfile.findUnique({
      where: { id: viewer.profileId },
      select: WORKER_FULL_SELECT,
    });
    return rows.map((row) => {
      if (own && row.id === own.id) {
        return serializeWorkerForViewer(toWorkerFull(own), viewer);
      }
      return serializeWorkerForViewer(toWorkerFull(row), viewer);
    });
  }

  return rows.map((row) => serializeWorkerForViewer(toWorkerFull(row), viewer));
}

export async function loadDirectoryWorker(
  viewer: DirectoryViewer,
  id: string,
): Promise<WorkerDirectoryItem | null> {
  if (canViewFullWorkerProfile(viewer, id)) {
    const row = await prisma.workerProfile.findUnique({
      where: { id },
      select: WORKER_FULL_SELECT,
    });
    return row ? serializeWorkerForViewer(toWorkerFull(row), viewer) : null;
  }

  const row = await prisma.workerProfile.findUnique({
    where: { id },
    select: WORKER_NAME_SELECT,
  });
  return row ? serializeWorkerForViewer(toWorkerFull(row), viewer) : null;
}

export async function loadDirectoryClinics(viewer: DirectoryViewer): Promise<ClinicDirectoryItem[]> {
  if (canViewFullClinicDetails(viewer)) {
    const rows = await prisma.clinicProfile.findMany({
      orderBy: { name: "asc" },
      select: CLINIC_FULL_SELECT,
    });
    return rows.map((row) => serializeClinicForViewer(toClinicFull(row), viewer));
  }

  const rows = await prisma.clinicProfile.findMany({
    orderBy: { name: "asc" },
    select: CLINIC_NAME_SELECT,
  });
  return rows.map((row) => serializeClinicForViewer(toClinicFull(row), viewer));
}

export async function loadDirectoryClinic(
  viewer: DirectoryViewer,
  id: string,
): Promise<ClinicDirectoryItem | null> {
  if (canViewFullClinicDetails(viewer)) {
    const row = await prisma.clinicProfile.findUnique({
      where: { id },
      select: CLINIC_FULL_SELECT,
    });
    return row ? serializeClinicForViewer(toClinicFull(row), viewer) : null;
  }

  const row = await prisma.clinicProfile.findUnique({
    where: { id },
    select: CLINIC_NAME_SELECT,
  });
  return row ? serializeClinicForViewer(toClinicFull(row), viewer) : null;
}

export async function loadDirectoryJobs(viewer: DirectoryViewer): Promise<JobDirectoryRecord[] | null> {
  if (!canViewJobListings(viewer)) return null;

  const now = new Date();
  const jobs = await prisma.jobPosting.findMany({
    where: publicOpenJobsWhere(now),
    include: {
      clinic: {
        select: { name: true, location: true, rating: true, reviewCount: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  const open = selectPublicOpenJobs(jobs, now).map(toJobRecord);
  return serializeJobsForViewer(open, viewer);
}

export async function loadDirectoryJob(
  viewer: DirectoryViewer,
  id: string,
): Promise<JobDirectoryRecord | null | "unauthenticated"> {
  if (!canViewJobListings(viewer)) return "unauthenticated";

  const job = await prisma.jobPosting.findUnique({
    where: { id },
    include: {
      clinic: {
        select: { name: true, location: true, rating: true, reviewCount: true },
      },
    },
  });
  if (!job) return null;
  return toJobRecord(job);
}
