export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createMetadata } from "@/lib/seo";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryWorker } from "@/lib/access/directory-queries";
import { workerDirectoryPrompt } from "@/lib/access/directory-access";
import {
  SignedOutDirectoryBanner,
  UnpaidClinicWorkerBanner,
  WorkerLimitedDirectoryBanner,
} from "@/components/access/access-banner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { MapPin, Star, Clock } from "lucide-react";
import { getFeatureFlags } from "@/lib/feature-flags/store";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags/keys";

export const metadata: Metadata = createMetadata({
  title: "Professional profile",
  description: "View a TempChair professional profile.",
  path: "/workers",
  noIndex: true,
});

export default async function WorkerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await getDirectoryViewer();
  const worker = await loadDirectoryWorker(viewer, id);
  if (!worker) notFound();
  const flags = await getFeatureFlags().catch(() => ({ ...DEFAULT_FEATURE_FLAGS }));

  const prompt = worker.access === "full" ? null : workerDirectoryPrompt(viewer);
  const name = `${worker.firstName} ${worker.lastName}`.trim();

  return (
    <div>
      <div className="border-b border-border bg-neutral">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <Link href="/workers" className="text-sm text-primary hover:underline">
            Back to professionals
          </Link>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.035em]">{name}</h1>
        </div>
      </div>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
        {prompt === "sign-in" ? (
          <SignedOutDirectoryBanner noun="professionals" returnPath={`/workers/${id}`} />
        ) : null}
        {prompt === "subscribe" ? <UnpaidClinicWorkerBanner /> : null}
        {prompt === "worker-limited" ? <WorkerLimitedDirectoryBanner /> : null}

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <Avatar className="h-14 w-14">
                <AvatarFallback className="bg-primary/10 font-semibold text-primary">
                  {worker.access === "full"
                    ? worker.initials
                    : `${worker.firstName[0] ?? ""}${worker.lastName[0] ?? ""}`.toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div>
                <h2 className="text-xl font-semibold">{name}</h2>
                {worker.access === "full" ? (
                  <p className="text-sm font-medium text-primary">{worker.specialty}</p>
                ) : (
                  <p className="text-sm text-muted-foreground">Full profile locked</p>
                )}
              </div>
            </div>

            {worker.access === "full" ? (
              <div className="mt-6 space-y-4">
                <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-4 w-4" />
                    {worker.location}
                  </span>
                  {flags.reviews ? (
                    <span className="flex items-center gap-1">
                      <Star className="h-4 w-4 fill-primary text-primary" />
                      {worker.rating} ({worker.reviewCount})
                    </span>
                  ) : null}
                  <span className="flex items-center gap-1">
                    <Clock className="h-4 w-4" />
                    {worker.availability}
                  </span>
                </div>
                <p className="text-sm leading-6">{worker.bio || "No bio yet."}</p>
                <p className="text-sm">
                  <span className="text-muted-foreground">Rate:</span> {worker.hourlyRate}
                </p>
                <p className="text-sm">
                  <span className="text-muted-foreground">Experience:</span> {worker.experience}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {worker.certifications.map((cert) => (
                    <Badge key={cert} variant="secondary">
                      {cert}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                Only this professional&apos;s name is available with your current access.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
