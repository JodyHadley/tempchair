/**
 * Explicit allowlists for profile updates. Server actions receive whatever the client
 * sends, regardless of the TypeScript type, so spreading the input into Prisma would let
 * a caller set fields like premiumTier, claimed, stripeCustomerId, rating or authUserId.
 */

export const WORKER_EDITABLE_FIELDS = [
  "firstName",
  "lastName",
  "specialty",
  "location",
  "bio",
  "experience",
  "hourlyRate",
  "availability",
  "certifications",
] as const;

export const CLINIC_EDITABLE_FIELDS = [
  "name",
  "contactName",
  "email",
  "location",
  "address",
  "phone",
  "website",
  "description",
] as const;

export function pickFields<K extends string>(
  input: unknown,
  allowed: readonly K[],
): Partial<Record<K, unknown>> {
  const out: Partial<Record<K, unknown>> = {};
  if (!input || typeof input !== "object") return out;
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(input, key)) {
      out[key] = (input as Record<string, unknown>)[key];
    }
  }
  return out;
}
