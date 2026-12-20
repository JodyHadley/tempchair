"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { AuthError, getSessionUser, requireAdmin } from "@/lib/auth/session";
import {
  DEFAULT_FEATURE_FLAGS,
  evaluateFeatureFlagToggle,
  isFeatureFlagKey,
  type FeatureFlagKey,
  type FeatureFlags,
} from "@/lib/feature-flags/keys";
import { getFeatureFlags } from "@/lib/feature-flags/store";

export type FeatureFlagActionResult =
  | { success: true; flags: FeatureFlags; key: FeatureFlagKey; enabled: boolean }
  | { success: false; error: string };

/** Public read used by the header and other client surfaces. Flags are not secrets. */
export async function getPublicFeatureFlags(): Promise<FeatureFlags> {
  try {
    return await getFeatureFlags();
  } catch (error) {
    console.error("Failed to load feature flags:", error);
    return { ...DEFAULT_FEATURE_FLAGS };
  }
}

export async function getAdminFeatureFlags(): Promise<FeatureFlags> {
  await requireAdmin();
  return getFeatureFlags();
}

export async function toggleFeatureFlag(key: string): Promise<FeatureFlagActionResult> {
  try {
    const session = await getSessionUser();
    const currentFlags = session?.isAdmin ? await getFeatureFlags() : DEFAULT_FEATURE_FLAGS;
    const currentlyEnabled = isFeatureFlagKey(key) ? currentFlags[key] : true;
    const decision = evaluateFeatureFlagToggle({
      signedIn: Boolean(session),
      isAdmin: Boolean(session?.isAdmin),
      key,
      currentlyEnabled,
    });
    if (!decision.ok) {
      return { success: false, error: decision.error };
    }

    await requireAdmin();

    const saved = await prisma.featureFlag.upsert({
      where: { key: decision.key },
      create: { key: decision.key, enabled: decision.nextEnabled },
      update: { enabled: decision.nextEnabled },
    });

    revalidatePath("/", "layout");

    const flags = await getFeatureFlags();
    return {
      success: true,
      flags: { ...flags, [decision.key]: saved.enabled },
      key: decision.key,
      enabled: saved.enabled,
    };
  } catch (error) {
    if (error instanceof AuthError) {
      return { success: false, error: error.message };
    }
    console.error("Failed to toggle feature flag:", error);
    return {
      success: false,
      error: "Could not update that feature. Apply the feature_flags migration if it has not been run yet.",
    };
  }
}
