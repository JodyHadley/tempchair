export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createMetadata } from "@/lib/seo";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryClinic } from "@/lib/access/directory-queries";
import { clinicLocationPanelForViewer } from "@/lib/maps/clinic-map";
import { SignedOutDirectoryBanner } from "@/components/access/access-banner";
import { ClinicLocationPanel } from "@/components/clinics/clinic-location-panel";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MapPin, Phone, Globe } from "lucide-react";
import { safeExternalHref } from "@/lib/safe-url";

export const metadata: Metadata = createMetadata({
  title: "Clinic profile",
  description: "View a TempChair clinic profile.",
  path: "/clinics",
  noIndex: true,
});

export default async function ClinicDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await getDirectoryViewer();
  const clinic = await loadDirectoryClinic(viewer, id);
  if (!clinic) notFound();

  const locationPanel = clinicLocationPanelForViewer(
    clinic,
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
  );

  return (
    <div>
      <div className="border-b border-border bg-neutral">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <Link href="/clinics" className="text-sm text-primary hover:underline">
            Back to clinics
          </Link>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.035em]">{clinic.name}</h1>
        </div>
      </div>
      <div
        className={
          locationPanel
            ? "mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"
            : "mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8"
        }
      >
        {clinic.access === "names" ? (
          <SignedOutDirectoryBanner noun="clinics" returnPath={`/clinics/${id}`} />
        ) : null}
        <div className={locationPanel ? "grid gap-6 lg:grid-cols-2 lg:items-start" : undefined}>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <Avatar className="h-14 w-14">
                  {clinic.access === "full" && clinic.logoUrl ? (
                    <AvatarImage src={clinic.logoUrl} alt={`${clinic.name} logo`} className="object-contain p-0.5" />
                  ) : null}
                  <AvatarFallback className="bg-primary/10 font-semibold text-primary">
                    {clinic.access === "full"
                      ? clinic.initials
                      : clinic.name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0] ?? "")
                          .join("")
                          .toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <h2 className="text-xl font-semibold">{clinic.name}</h2>
              </div>
              {clinic.access === "full" ? (
                <div className="mt-6 space-y-3 text-sm text-muted-foreground">
                  <p>{clinic.description}</p>
                  <p className="flex items-center gap-1">
                    <MapPin className="h-4 w-4" />
                    {clinic.address || clinic.location}
                  </p>
                  {clinic.phone ? (
                    <p className="flex items-center gap-1">
                      <Phone className="h-4 w-4" />
                      {clinic.phone}
                    </p>
                  ) : null}
                  {safeExternalHref(clinic.website) ? (
                    <a
                      href={safeExternalHref(clinic.website) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-primary hover:underline"
                    >
                      <Globe className="h-4 w-4" />
                      Website
                    </a>
                  ) : null}
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  Sign in or create an account to view full clinic information.
                </p>
              )}
            </CardContent>
          </Card>
          {locationPanel ? (
            <ClinicLocationPanel clinicName={clinic.name} panel={locationPanel} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
