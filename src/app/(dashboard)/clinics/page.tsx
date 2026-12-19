export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MapPin, Phone, Star, ShieldCheck, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { getAllClinics } from "@/lib/db/queries";
import { createMetadata } from "@/lib/seo";
import { safeExternalHref } from "@/lib/safe-url";

export const metadata: Metadata = createMetadata({
  title: "Dental Clinic Directory",
  description:
    "Browse Boise and Treasure Valley dental clinics on TempChair. Claim your practice or find clinics hiring temp hygienists, assistants, and dentists.",
  path: "/clinics",
});

export default async function ClinicsPage() {
  const allClinics = await getAllClinics();
  const claimed = allClinics.filter((c) => c.claimed);
  const unclaimed = allClinics.filter((c) => !c.claimed);

  const locationGroups = unclaimed.reduce<Record<string, typeof unclaimed>>(
    (acc, clinic) => {
      const loc = clinic.location;
      if (!acc[loc]) acc[loc] = [];
      acc[loc].push(clinic);
      return acc;
    },
    {},
  );

  return (
    <div>
      <div className="border-b border-border bg-neutral">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-medium tracking-[-0.035em]">Dental Clinics Directory</h1>
          <p className="mt-1 text-muted-foreground">
            {allClinics.length} dental clinics in the Treasure Valley. Claim your clinic to start posting positions.
          </p>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

      {claimed.length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-4">
            Active on TempChair
          </h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {claimed.map((clinic) => (
              <Card key={clinic.id} className="border-primary/20 hover:shadow-md transition-shadow">
                <CardContent className="p-5">
                  <div className="flex items-start gap-3">
                    <Avatar className="h-12 w-12">
                      {clinic.logoUrl ? (
                        <AvatarImage src={clinic.logoUrl} alt={`${clinic.name} logo`} className="object-contain p-0.5" />
                      ) : null}
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                        {clinic.initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold truncate">{clinic.name}</h3>
                        <Badge variant="default" className="text-[10px] shrink-0">
                          <ShieldCheck className="mr-0.5 h-3 w-3" />
                          Verified
                        </Badge>
                      </div>
                      <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {clinic.location}
                        </span>
                        {clinic.rating > 0 && (
                          <span className="flex items-center gap-1">
                            <Star className="h-3 w-3 fill-primary text-primary" />
                            {clinic.rating} ({clinic.reviewCount})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground line-clamp-2">{clinic.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {clinic.address}
                    </span>
                    {clinic.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {clinic.phone}
                      </span>
                    )}
                    {safeExternalHref(clinic.website) && (
                      <a
                        href={safeExternalHref(clinic.website) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-primary hover:underline"
                      >
                        <Globe className="h-3 w-3" />
                        Website
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {Object.entries(locationGroups)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([location, locationClinics]) => (
          <div key={location} className="mt-10">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-4">
              {location} ({locationClinics.length})
            </h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {locationClinics.map((clinic) => (
                <Card key={clinic.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-5">
                    <div className="flex items-start gap-3">
                      <Avatar className="h-12 w-12">
                        {clinic.logoUrl ? (
                          <AvatarImage src={clinic.logoUrl} alt={`${clinic.name} logo`} className="object-contain p-0.5" />
                        ) : null}
                        <AvatarFallback className="bg-muted text-muted-foreground font-semibold">
                          {clinic.initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold truncate">{clinic.name}</h3>
                          <Badge variant="outline" className="text-[10px] shrink-0">
                            Unclaimed
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {clinic.location}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground line-clamp-2">{clinic.description}</p>
                    <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                      {clinic.address && (
                        <p className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {clinic.address}
                        </p>
                      )}
                      {clinic.phone && (
                        <p className="flex items-center gap-1">
                          <Phone className="h-3 w-3 shrink-0" />
                          {clinic.phone}
                        </p>
                      )}
                      {safeExternalHref(clinic.website) && (
                        <a
                          href={safeExternalHref(clinic.website) ?? undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-primary hover:underline"
                        >
                          <Globe className="h-3 w-3 shrink-0" />
                          {clinic.website?.replace(/^https?:\/\//, "")}
                        </a>
                      )}
                    </div>
                    <Link
                      href="/claim"
                      className={cn(buttonVariants({ size: "sm", variant: "outline" }), "mt-3 w-full text-xs")}
                    >
                      Claim This Clinic
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
