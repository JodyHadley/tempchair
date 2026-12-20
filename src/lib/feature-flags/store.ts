import "server-only";

import { cache } from "react";
import { prisma } from "@/lib/db/prisma";
import {
  DEFAULT_FEATURE_FLAGS,
  disabledFeatureMessage,
  normalizeFeatureFlags,
  type FeatureFlagKey,
  type FeatureFlags,
} from "@/lib/feature-flags/keys";

function isMissingFeatureFlagsTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  const message = "message" in error ? String(error.message) : "";
  return (
    code === "P2021" ||
    (/feature_flags/i.test(message) && /does not exist|not exist/i.test(message))
  );
}

/**
 * Read all four flags. If the table has not been migrated yet, keep current
 * product behavior (everything on) so the rest of the app stays usable.
 */
export const getFeatureFlags = cache(async (): Promise<FeatureFlags> => {
  try {
    const rows = await prisma.featureFlag.findMany({
      select: { key: true, enabled: true },
    });
    return normalizeFeatureFlags(rows);
  } catch (error) {
    if (isMissingFeatureFlagsTable(error)) {
      console.error("feature_flags table is missing; defaulting all flags to on.");
      return { ...DEFAULT_FEATURE_FLAGS };
    }
    throw error;
  }
});

export async function isFeatureEnabled(key: FeatureFlagKey): Promise<boolean> {
  const flags = await getFeatureFlags();
  return flags[key];
}

export async function featureDisabledResult(
  key: FeatureFlagKey,
): Promise<{ success: false; error: string } | null> {
  if (await isFeatureEnabled(key)) return null;
  return { success: false, error: disabledFeatureMessage(key) };
}
