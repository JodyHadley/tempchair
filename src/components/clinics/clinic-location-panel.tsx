"use client";

import { useState } from "react";
import { ExternalLink, MapPin, Navigation } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ClinicLocationPanelModel } from "@/lib/maps/clinic-map";

type LocationTab = "map" | "street-view";

function MapsEmbedFrame({ src, title }: { src: string; title: string }) {
  return (
    <iframe
      title={title}
      src={src}
      className="h-[280px] w-full rounded-md border border-border bg-muted sm:h-[320px]"
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      allowFullScreen
    />
  );
}

function MapsExternalLinks({ mapsSearchUrl }: { mapsSearchUrl: string }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <a
        href={mapsSearchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ variant: "gold" }), "w-full sm:w-auto")}
      >
        <Navigation className="h-4 w-4" />
        Get Directions
      </a>
      <a
        href={mapsSearchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-auto")}
      >
        <ExternalLink className="h-4 w-4" />
        Open in Google Maps
      </a>
    </div>
  );
}

function StreetViewEmptyState({ mapsSearchUrl }: { mapsSearchUrl: string | null }) {
  return (
    <div className="flex h-[280px] flex-col items-center justify-center rounded-md border border-dashed border-border bg-neutral px-6 text-center sm:h-[320px]">
      <MapPin className="h-8 w-8 text-gold" />
      <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
        Street View preview will appear once coordinates are verified for this office
      </p>
      {mapsSearchUrl ? (
        <a
          href={mapsSearchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}
        >
          Open in Google Maps
        </a>
      ) : null}
    </div>
  );
}

export function ClinicLocationPanel({
  clinicName,
  panel,
}: {
  clinicName: string;
  panel: ClinicLocationPanelModel;
}) {
  const [tab, setTab] = useState<LocationTab>("map");

  return (
    <Card className="h-full border-navy/10">
      <CardContent className="flex h-full flex-col gap-4 p-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold">Location</p>
          <h2 className="mt-1 text-lg font-medium tracking-[-0.02em] text-navy">Map & Street View</h2>
          <p className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>{panel.addressLabel}</span>
          </p>
        </div>

        {panel.hasApiKey ? (
          <>
            <div
              className="inline-flex w-fit rounded-md border border-border bg-muted p-[3px]"
              role="tablist"
              aria-label="Clinic location views"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "map"}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  tab === "map"
                    ? "bg-background text-navy shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setTab("map")}
              >
                Map
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "street-view"}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  tab === "street-view"
                    ? "bg-background text-navy shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setTab("street-view")}
              >
                Street View
              </button>
            </div>

            {tab === "map" ? (
              panel.mapEmbedUrl ? (
                <MapsEmbedFrame src={panel.mapEmbedUrl} title={`Map of ${clinicName}`} />
              ) : (
                <div className="flex h-[280px] items-center justify-center rounded-md border border-dashed border-border bg-neutral px-6 text-center text-sm text-muted-foreground sm:h-[320px]">
                  A map preview will appear when this office has an address.
                </div>
              )
            ) : panel.streetViewEmbedUrl ? (
              <MapsEmbedFrame src={panel.streetViewEmbedUrl} title={`Street View of ${clinicName}`} />
            ) : (
              <StreetViewEmptyState mapsSearchUrl={panel.mapsSearchUrl} />
            )}
          </>
        ) : (
          <div className="rounded-md border border-border bg-neutral px-4 py-5">
            <p className="text-sm leading-6 text-muted-foreground">
              Open this office in Google Maps for directions and a Street View preview.
            </p>
          </div>
        )}

        {panel.mapsSearchUrl ? <MapsExternalLinks mapsSearchUrl={panel.mapsSearchUrl} /> : null}
      </CardContent>
    </Card>
  );
}
