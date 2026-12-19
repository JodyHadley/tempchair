import "server-only";

import { getSessionUser } from "@/lib/auth/session";
import { clinicHasActivePremiumAccess } from "@/lib/billing/clinic-subscription";
import { prisma } from "@/lib/db/prisma";
import { SIGNED_OUT_VIEWER, type DirectoryViewer } from "@/lib/access/directory-access";

export async function getDirectoryViewer(): Promise<DirectoryViewer> {
  try {
    const session = await getSessionUser();
    if (!session) return SIGNED_OUT_VIEWER;

    let clinicHasActiveSubscription = false;
    if (session.role === "clinic" && session.profileId) {
      const clinic = await prisma.clinicProfile.findUnique({
        where: { id: session.profileId },
        select: { premiumTier: true, premiumTrialEndsAt: true },
      });
      clinicHasActiveSubscription = clinicHasActivePremiumAccess(clinic);
    }

    return {
      signedIn: true,
      isAdmin: session.isAdmin,
      role: session.role,
      profileId: session.profileId,
      clinicHasActiveSubscription,
    };
  } catch {
    return SIGNED_OUT_VIEWER;
  }
}
