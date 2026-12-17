"use server";

import { stripe, PRICES } from "./stripe";
import { prisma } from "@/lib/db/prisma";
import { revalidatePath } from "next/cache";
import {
  AuthError,
  requireClinic,
} from "@/lib/auth/session";

export async function createPostingCheckout(clinicId: string) {
  try {
    await requireClinic(clinicId);

    const clinic = await prisma.clinicProfile.findUnique({
      where: { id: clinicId },
      select: { name: true, email: true },
    });

    if (!clinic) return { error: "Clinic not found." };

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "Job Posting — TempChair",
              description: "Post one position for 30 days",
            },
            unit_amount: PRICES.POSTING,
          },
          quantity: 1,
        },
      ],
      customer_email: clinic.email || undefined,
      metadata: {
        clinicId,
        type: "posting",
      },
      success_url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://tempchair.com"}/dashboard?payment=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://tempchair.com"}/dashboard?payment=cancelled`,
    });

    return { url: session.url };
  } catch (err) {
    if (err instanceof AuthError) return { error: err.message };
    console.error("createPostingCheckout failed:", err);
    return { error: "Unable to start checkout." };
  }
}

export async function createPremiumCheckout(clinicId: string) {
  try {
    await requireClinic(clinicId);

    const clinic = await prisma.clinicProfile.findUnique({
      where: { id: clinicId },
      select: { name: true, email: true, authUserId: true },
    });

    if (!clinic) return { error: "Clinic not found." };

    let customerId: string | undefined;
    const existingCustomers = await stripe.customers.list({
      email: clinic.email || undefined,
      limit: 1,
    });
    if (existingCustomers.data.length > 0) {
      customerId = existingCustomers.data[0].id;
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "TempChair Premium",
              description: "Unlimited postings, private reviews, market insights",
            },
            unit_amount: PRICES.PREMIUM_MONTHLY,
            recurring: { interval: "month" },
          },
          quantity: 1,
        },
      ],
      customer: customerId,
      customer_email: customerId ? undefined : clinic.email || undefined,
      metadata: {
        clinicId,
        type: "premium",
      },
      success_url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://tempchair.com"}/dashboard?payment=premium_success`,
      cancel_url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://tempchair.com"}/dashboard?payment=cancelled`,
    });

    return { url: session.url };
  } catch (err) {
    if (err instanceof AuthError) return { error: err.message };
    console.error("createPremiumCheckout failed:", err);
    return { error: "Unable to start checkout." };
  }
}

/**
 * Not callable to grant premium from the client.
 * Premium activation happens via Stripe webhook only.
 */
export async function handlePaymentSuccess(_clinicId: string, _type: string) {
  return {
    success: false as const,
    error: "Payments are confirmed by Stripe webhook only.",
  };
}

export async function getClinicBillingData(clinicId: string) {
  try {
    await requireClinic(clinicId);

    const clinic = await prisma.clinicProfile.findUnique({
      where: { id: clinicId },
      select: { stripeCustomerId: true, email: true },
    });

    if (!clinic) return null;

    let payments: {
      id: string;
      amount: number;
      description: string;
      status: string;
      date: string;
      receiptUrl: string | null;
    }[] = [];

    let subscription: {
      id: string;
      status: string;
      currentPeriodEnd: string;
      cancelAtPeriodEnd: boolean;
    } | null = null;

    let customerId = clinic.stripeCustomerId;
    if (!customerId && clinic.email) {
      const customers = await stripe.customers.list({ email: clinic.email, limit: 1 });
      if (customers.data.length > 0) {
        customerId = customers.data[0].id;
        await prisma.clinicProfile.update({
          where: { id: clinicId },
          data: { stripeCustomerId: customerId },
        }).catch(() => {});
      }
    }

    if (customerId) {
      const charges = await stripe.charges.list({ customer: customerId, limit: 50 });
      payments = charges.data.map((c) => ({
        id: c.id,
        amount: c.amount,
        description:
          c.description ||
          (c.amount === 3500
            ? "Job Posting"
            : c.amount === 8900
              ? "Premium Subscription"
              : "Payment"),
        status: c.status,
        date: new Date(c.created * 1000).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
        receiptUrl: c.receipt_url,
      }));

      const subs = await stripe.subscriptions.list({
        customer: customerId,
        status: "active",
        limit: 1,
      });
      if (subs.data.length > 0) {
        const sub = subs.data[0];
        const legacyPeriodEnd =
          "current_period_end" in sub &&
          typeof (sub as { current_period_end?: unknown }).current_period_end === "number"
            ? (sub as { current_period_end: number }).current_period_end
            : undefined;
        const periodEnd = legacyPeriodEnd ?? sub.items.data[0]?.current_period_end ?? 0;
        subscription = {
          id: sub.id,
          status: sub.status,
          currentPeriodEnd: new Date(periodEnd * 1000).toLocaleDateString(
            "en-US",
            { month: "short", day: "numeric", year: "numeric" },
          ),
          cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
        };
      }
    }

    return { payments, subscription };
  } catch (err) {
    if (err instanceof AuthError) return null;
    console.error("getClinicBillingData failed:", err);
    return null;
  }
}

export async function cancelPremiumSubscription(clinicId: string) {
  try {
    await requireClinic(clinicId);

    const clinic = await prisma.clinicProfile.findUnique({
      where: { id: clinicId },
      select: { stripeCustomerId: true },
    });

    if (!clinic?.stripeCustomerId) return { error: "No subscription found." };

    const subs = await stripe.subscriptions.list({
      customer: clinic.stripeCustomerId,
      status: "active",
      limit: 1,
    });
    if (subs.data.length === 0) return { error: "No active subscription found." };

    await stripe.subscriptions.update(subs.data[0].id, { cancel_at_period_end: true });
    revalidatePath("/dashboard");
    return { success: true as const };
  } catch (err) {
    if (err instanceof AuthError) return { error: err.message };
    return { error: "Unable to cancel subscription." };
  }
}

export async function getClinicPaymentStatus(clinicId: string) {
  try {
    await requireClinic(clinicId);

    const clinic = await prisma.clinicProfile.findUnique({
      where: { id: clinicId },
      select: { premiumTier: true, premiumTrialEndsAt: true },
    });

    if (!clinic) return null;

    const isPremium =
      clinic.premiumTier ||
      (clinic.premiumTrialEndsAt !== null &&
        new Date(clinic.premiumTrialEndsAt) > new Date());

    const trialDaysLeft =
      clinic.premiumTrialEndsAt && !clinic.premiumTier
        ? Math.max(
            0,
            Math.ceil(
              (new Date(clinic.premiumTrialEndsAt).getTime() - Date.now()) /
                (1000 * 60 * 60 * 24),
            ),
          )
        : null;

    return { isPremium, isPaidPremium: clinic.premiumTier, trialDaysLeft };
  } catch (err) {
    if (err instanceof AuthError) return null;
    return null;
  }
}
