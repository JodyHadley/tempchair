export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { createMetadata } from "@/lib/seo";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryJob } from "@/lib/access/directory-queries";
import { canViewJobListings } from "@/lib/access/directory-access";
import { AuthGate } from "@/components/access/auth-gate";
import { MapPin, Clock, CalendarDays, Building2 } from "lucide-react";

export const metadata: Metadata = createMetadata({
  title: "Position details",
  description: "View a TempChair shift after signing in.",
  path: "/jobs",
  noIndex: true,
});

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await getDirectoryViewer();

  if (!canViewJobListings(viewer)) {
    return (
      <div className="bg-white">
        <div className="border-b border-border bg-neutral">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <h1 className="text-3xl font-medium tracking-[-0.035em]">Position details</h1>
            <p className="mt-1 text-muted-foreground">
              Sign in or create an account to view this shift.
            </p>
          </div>
        </div>
        <AuthGate
          title="Sign in to view this position"
          description="Job details are available to TempChair members. Sign in or create an account to continue."
          returnPath={`/jobs/${id}`}
          signUpRole="worker"
        />
      </div>
    );
  }

  const job = await loadDirectoryJob(viewer, id);
  if (!job || job === "unauthenticated") notFound();

  return (
    <div className="bg-white">
      <div className="border-b border-border bg-neutral">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <Link href="/jobs" className="text-sm text-primary hover:underline">
            Back to open positions
          </Link>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.035em]">{job.title}</h1>
        </div>
      </div>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{job.type}</Badge>
              <span className="text-lg font-semibold tracking-[-0.03em] text-navy">{job.rate}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1">
                <Building2 className="h-4 w-4" />
                {job.clinic.name}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="h-4 w-4" />
                {job.clinic.location}
              </span>
              <span className="flex items-center gap-1">
                <CalendarDays className="h-4 w-4" />
                {job.dates}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                {job.hours}
              </span>
            </div>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">{job.description}</p>
            <Link href="/jobs" className={cn(buttonVariants(), "mt-6")}>
              Browse all positions
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
