export const FEATURE_FLAG_KEYS = [
  "messages",
  "reviews",
  "credentials",
  "unclaimed_offices",
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

export type FeatureFlags = Record<FeatureFlagKey, boolean>;

export const FEATURE_FLAG_LABELS: Record<FeatureFlagKey, string> = {
  messages: "Messages",
  reviews: "Reviews",
  credentials: "Credentials",
  unclaimed_offices: "Unclaimed offices",
};

/** Existing product behavior: every gated feature starts on. */
export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  messages: true,
  reviews: true,
  credentials: true,
  unclaimed_offices: true,
};

export function isFeatureFlagKey(value: unknown): value is FeatureFlagKey {
  return typeof value === "string" && (FEATURE_FLAG_KEYS as readonly string[]).includes(value);
}

export function normalizeFeatureFlags(
  rows: Array<{ key: string; enabled: boolean }> | null | undefined,
): FeatureFlags {
  const flags = { ...DEFAULT_FEATURE_FLAGS };
  if (!rows) return flags;
  for (const row of rows) {
    if (isFeatureFlagKey(row.key)) {
      flags[row.key] = Boolean(row.enabled);
    }
  }
  return flags;
}

export function disabledFeatureMessage(key: FeatureFlagKey): string {
  return `${FEATURE_FLAG_LABELS[key]} is currently turned off.`;
}

export type FeatureFlagToggleDecision =
  | { ok: true; key: FeatureFlagKey; nextEnabled: boolean }
  | { ok: false; error: string };

/**
 * Pure authorization + toggle decision used by the admin server action and tests.
 * Non-admins and signed-out callers are rejected before any persistence.
 */
export function evaluateFeatureFlagToggle(input: {
  signedIn: boolean;
  isAdmin: boolean;
  key: unknown;
  currentlyEnabled: boolean;
}): FeatureFlagToggleDecision {
  if (!input.signedIn) {
    return { ok: false, error: "You must be signed in." };
  }
  if (!input.isAdmin) {
    return { ok: false, error: "Admin access required." };
  }
  if (!isFeatureFlagKey(input.key)) {
    return { ok: false, error: "Unknown feature flag." };
  }
  return { ok: true, key: input.key, nextEnabled: !input.currentlyEnabled };
}
