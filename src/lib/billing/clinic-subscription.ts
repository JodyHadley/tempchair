/**
 * Clinic Premium access as modeled in this app:
 * - `premiumTier` is the paid Stripe subscription flag (webhook sets/clears it;
 *   admins can also toggle it).
 * - `premiumTrialEndsAt` is the 60-day Premium trial granted at clinic signup.
 *
 * Dashboard billing treats either as full Premium access. Worker-directory
 * paywall checks use the same rule so trial clinics keep the access the rest
 * of the product already grants them.
 */
export function clinicHasActivePremiumAccess(
  clinic: {
    premiumTier: boolean;
    premiumTrialEndsAt: Date | string | null;
  } | null,
  now: Date = new Date(),
): boolean {
  if (!clinic) return false;
  if (clinic.premiumTier) return true;
  if (!clinic.premiumTrialEndsAt) return false;
  const endsAt = new Date(clinic.premiumTrialEndsAt);
  return !Number.isNaN(endsAt.getTime()) && endsAt > now;
}
