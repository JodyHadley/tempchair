export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { getUnclaimedClinics } from "@/lib/db/queries";
import { ClaimForm } from "@/components/claim/claim-form";
import { createMetadata } from "@/lib/seo";
import { isFeatureEnabled } from "@/lib/feature-flags/store";

export const metadata: Metadata = createMetadata({
  title: "Claim Your Clinic",
  description:
    "Claim your dental practice profile on TempChair. Many Treasure Valley clinics are pre-listed — verify ownership and start posting shifts free during launch.",
  path: "/claim",
});

export default async function ClaimPage() {
  const unclaimedOfficesEnabled = await isFeatureEnabled("unclaimed_offices").catch(() => true);
  const unclaimed = unclaimedOfficesEnabled ? await getUnclaimedClinics() : [];

  const clinics = unclaimed.map((c) => ({
    id: c.id,
    name: c.name,
    initials: c.initials,
    location: c.location,
    address: c.address,
    phone: c.phone,
    logoUrl: c.logoUrl,
  }));

  return <ClaimForm clinics={clinics} enabled={unclaimedOfficesEnabled} />;
}
