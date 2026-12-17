import type Stripe from "stripe";

export type WebhookVerification =
  | { ok: true; event: Stripe.Event }
  | { ok: false; status: 400; error: string };

type ConstructEvent = (payload: string, signature: string, secret: string) => Stripe.Event;

/**
 * Verify a Stripe webhook. Always requires the stripe-signature header and
 * STRIPE_WEBHOOK_SECRET, and always verifies with constructEvent. There is no
 * unverified fallback in any environment.
 */
export function verifyStripeWebhook(
  body: string,
  signature: string | null,
  secret: string | undefined,
  constructEvent: ConstructEvent,
): WebhookVerification {
  if (!secret) {
    return { ok: false, status: 400, error: "Webhook secret not configured" };
  }
  if (!signature) {
    return { ok: false, status: 400, error: "Missing stripe-signature header" };
  }
  try {
    return { ok: true, event: constructEvent(body, signature, secret) };
  } catch {
    return { ok: false, status: 400, error: "Invalid signature" };
  }
}
