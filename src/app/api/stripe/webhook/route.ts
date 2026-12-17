import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe/stripe";
import { prisma } from "@/lib/db/prisma";
import type Stripe from "stripe";
import { verifyStripeWebhook } from "@/lib/stripe/verify-webhook";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  const verified = verifyStripeWebhook(
    body,
    signature,
    process.env.STRIPE_WEBHOOK_SECRET,
    (payload, sig, secret) => stripe.webhooks.constructEvent(payload, sig, secret),
  );
  if (!verified.ok) {
    console.error("Webhook rejected:", verified.error);
    return NextResponse.json({ error: verified.error }, { status: verified.status });
  }
  const event: Stripe.Event = verified.event;

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const clinicId = session.metadata?.clinicId;
        const type = session.metadata?.type;

        // Save Stripe customer ID if we have one
        if (clinicId && session.customer) {
          const custId = typeof session.customer === "string" ? session.customer : session.customer.id;
          await prisma.clinicProfile.update({
            where: { id: clinicId },
            data: { stripeCustomerId: custId },
          }).catch(() => {}); // Ignore if already set
        }

        if (clinicId && type === "premium") {
          await prisma.clinicProfile.update({
            where: { id: clinicId },
            data: { premiumTier: true },
          });
          console.log(`Premium activated for clinic ${clinicId}`);
        }

        if (clinicId && type === "posting") {
          console.log(`Posting payment received for clinic ${clinicId}`);
        }
        break;
      }

      case "customer.subscription.deleted": {
        // Premium subscription cancelled
        const subscription = event.data.object as Stripe.Subscription;
        const clinicId = subscription.metadata?.clinicId;
        if (clinicId) {
          await prisma.clinicProfile.update({
            where: { id: clinicId },
            data: { premiumTier: false },
          });
          console.log(`Premium deactivated for clinic ${clinicId}`);
        }
        break;
      }

      default:
        // Unhandled event type
        break;
    }
  } catch (err) {
    console.error("Webhook handler error:", err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
