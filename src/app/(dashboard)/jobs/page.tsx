export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { JobsPageClient } from "@/components/jobs/jobs-page-client";
import { EmptyShiftsPanel } from "@/components/ui/empty-shifts-panel";
import { createMetadata } from "@/lib/seo";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryJobs } from "@/lib/access/directory-queries";
import { canViewJobListings } from "@/lib/access/directory-access";
import { AuthGate } from "@/components/access/auth-gate";
import { getFeatureFlags } from "@/lib/feature-flags/store";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags/keys";

export const metadata: Metadata = createMetadata({
  title: "Open Dental Positions",
  description:
    "Browse open temp dental jobs in Boise and the Treasure Valley. Hygienist, assistant, and dentist shifts — apply free on TempChair.",
  path: "/jobs",
  keywords: [
    "dental hygienist temp jobs Idaho",
    "dental assistant jobs Boise",
    "temp dentist Boise",
    "open dental shifts Treasure Valley",
  ],
});

export default async function JobsPage() {
  const viewer = await getDirectoryViewer();

  if (!canViewJobListings(viewer)) {
    return (
      <div className="bg-white">
        <div className="border-b border-border bg-neutral">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <h1 className="text-3xl font-medium tracking-[-0.035em]">Open Positions</h1>
            <p className="mt-1 text-muted-foreground">
              Sign in or create an account to browse available shifts.
            </p>
          </div>
        </div>
        <AuthGate
          title="Sign in to view open positions"
          description="Job listings and shift details are available to TempChair members. Sign in or create a free account to continue."
          returnPath="/jobs"
          signUpRole="worker"
        />
      </div>
    );
  }

  const openJobs = (await loadDirectoryJobs(viewer)) ?? [];

  let workerApplications: { jobId: string; status: string }[] = [];
  let workerSpecialty: string | null = null;
  let userRole: "worker" | "clinic" | null = null;

  try {
    const session = await getSessionUser();
    if (session?.role === "worker" && session.profileId) {
      userRole = "worker";
      const [apps, worker] = await Promise.all([
        prisma.application.findMany({
          where: { workerId: session.profileId },
          select: { jobId: true, status: true },
        }),
        prisma.workerProfile.findUnique({
          where: { id: session.profileId },
          select: { specialty: true },
        }),
      ]);
      workerApplications = apps;
      workerSpecialty = worker?.specialty ?? null;
    } else if (session?.role === "clinic") {
      userRole = "clinic";
    }
  } catch {
    // Session lookup failed after the viewer already passed the gate.
  }

  const sortedJobs = [...openJobs].sort(
    (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
  );

  let bookedJobs: typeof sortedJobs = [];
  if (workerSpecialty) {
    const acceptedApps = workerApplications.filter((a) => a.status === "accepted");
    if (acceptedApps.length > 0) {
      const bookedJobRecords = await prisma.jobPosting.findMany({
        where: { id: { in: acceptedApps.map((a) => a.jobId) } },
        include: {
          clinic: { select: { name: true, location: true, rating: true, reviewCount: true } },
        },
      });
      const flags = await getFeatureFlags().catch(() => ({ ...DEFAULT_FEATURE_FLAGS }));
      bookedJobs = bookedJobRecords.map((job) => ({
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
          rating: flags.reviews ? job.clinic.rating : 0,
          reviewCount: flags.reviews ? job.clinic.reviewCount : 0,
        },
      }));
    }
  }

  const postCta =
    userRole === "clinic"
      ? { href: "/dashboard?post=1", label: "Post a Position" }
      : userRole === "worker"
        ? null
        : { href: "/dashboard", label: "Dashboard" };

  return (
    <div className="bg-white">
      <div className="border-b border-border bg-neutral">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <h1 className="text-3xl font-medium tracking-[-0.035em]">Open Positions</h1>
            <p className="mt-1 text-muted-foreground">
              Browse available shifts and positions at dental clinics near you.
            </p>
          </div>
          {postCta && (
            <Link href={postCta.href} className={cn(buttonVariants())}>
              {postCta.label}
            </Link>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {sortedJobs.length === 0 ? (
          <EmptyShiftsPanel
            title="No open positions right now. Check back soon!"
            description="When clinics post shifts, they will appear here for you to browse and apply."
            actionLabel={userRole === "clinic" ? "Post a position" : undefined}
            href={userRole === "clinic" ? "/dashboard?post=1" : undefined}
          />
        ) : (
          <JobsPageClient
            jobs={sortedJobs}
            bookedJobs={bookedJobs}
            workerApplications={workerApplications}
            workerSpecialty={workerSpecialty}
          />
        )}
      </div>
    </div>
  );
}
