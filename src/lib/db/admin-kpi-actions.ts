"use server";

import { prisma } from "./prisma";
import { stripe } from "@/lib/stripe/stripe";
import { requireAdmin } from "@/lib/auth/session";
import { publicOpenJobsWhere, selectPublicOpenJobs } from "@/lib/jobs/expiration";

export async function getWorkerDetails() {
  await requireAdmin();

  const workers = await prisma.workerProfile.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      specialty: true,
      location: true,
      createdAt: true,
    },
  });

  return { workers, totalWorkers: workers.length };
}

export async function getActiveClinicDetails() {
  await requireAdmin();

  const clinics = await prisma.clinicProfile.findMany({
    where: { claimed: true },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      location: true,
      premiumTier: true,
      premiumTrialEndsAt: true,
      createdAt: true,
    },
  });

  return { clinics, totalClinics: clinics.length };
}

export async function getOpenJobDetails() {
  await requireAdmin();

  const now = new Date();
  const jobs = await prisma.jobPosting.findMany({
    where: publicOpenJobsWhere(now),
    orderBy: { createdAt: "desc" },
    include: {
      clinic: { select: { name: true, location: true } },
      _count: { select: { applications: true } },
    },
  });

  const openJobs = selectPublicOpenJobs(jobs, now);
  return { jobs: openJobs, total: openJobs.length };
}

export async function getPendingApplicationDetails() {
  await requireAdmin();

  const applications = await prisma.application.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "desc" },
    include: {
      worker: { select: { firstName: true, lastName: true, specialty: true } },
      job: { select: { title: true, dates: true, clinic: { select: { name: true } } } },
    },
  });

  return { applications, total: applications.length };
}

export async function getRevenueDetails() {
  await requireAdmin();

  let payments: {
    id: string;
    amount: number;
    description: string;
    status: string;
    date: string;
    email: string | null;
  }[] = [];

  let monthlyRevenue: { month: string; amount: number }[] = [];

  try {
    const charges = await stripe.charges.list({ limit: 100 });
    payments = charges.data.map((c) => ({
      id: c.id,
      amount: c.amount,
      description: c.description || (c.amount === 3500 ? "Job Posting ($35)" : c.amount === 8900 ? "Premium Subscription ($89)" : `Payment ($${(c.amount / 100).toFixed(2)})`),
      status: c.status,
      date: new Date(c.created * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      email: c.billing_details?.email || null,
    }));

    const byMonth: Record<string, number> = {};
    charges.data.filter((c) => c.status === "succeeded").forEach((c) => {
      const month = new Date(c.created * 1000).toLocaleDateString("en-US", { month: "short", year: "numeric" });
      byMonth[month] = (byMonth[month] || 0) + c.amount;
    });
    monthlyRevenue = Object.entries(byMonth).map(([month, amount]) => ({ month, amount }));
  } catch {
    // Stripe may fail
  }

  const totalRevenue = payments.filter((p) => p.status === "succeeded").reduce((sum, p) => sum + p.amount, 0);
  const postingRevenue = payments.filter((p) => p.status === "succeeded" && p.amount === 3500).reduce((sum, p) => sum + p.amount, 0);
  const premiumRevenue = payments.filter((p) => p.status === "succeeded" && p.amount === 8900).reduce((sum, p) => sum + p.amount, 0);

  return { payments, monthlyRevenue, totalRevenue, postingRevenue, premiumRevenue };
}

export async function getPremiumSubscriptionDetails() {
  await requireAdmin();

  const now = new Date();
  const clinics = await prisma.clinicProfile.findMany({
    where: {
      claimed: true,
      OR: [
        { premiumTier: true },
        { premiumTrialEndsAt: { gt: now } },
      ],
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      location: true,
      premiumTier: true,
      premiumTrialEndsAt: true,
      stripeCustomerId: true,
    },
  });

  let subscriptions: {
    id: string;
    status: string;
    customerId: string | null;
    email: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  }[] = [];

  try {
    const subs = await stripe.subscriptions.list({
      status: "active",
      limit: 100,
      expand: ["data.customer"],
    });
    subscriptions = subs.data.map((sub) => {
      const customer = sub.customer;
      const customerId = typeof customer === "string" ? customer : customer?.id ?? null;
      const email =
        typeof customer === "object" && customer && "email" in customer
          ? customer.email ?? null
          : null;
      const periodEnd = sub.items.data[0]?.current_period_end;
      return {
        id: sub.id,
        status: sub.status,
        customerId,
        email,
        currentPeriodEnd: periodEnd
          ? new Date(periodEnd * 1000).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : null,
        cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
      };
    });
  } catch {
    // Stripe may fail
  }

  return { clinics, subscriptions, totalClinics: clinics.length, totalSubscriptions: subscriptions.length };
}

export async function getMessageDetails() {
  await requireAdmin();

  const [messages, totalMessages] = await Promise.all([
    prisma.message.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, senderRole: true, senderName: true, content: true, createdAt: true },
    }),
    prisma.message.count(),
  ]);

  return { messages, totalMessages };
}

export async function getReviewDetails() {
  await requireAdmin();

  const [reviews, totalReviews] = await Promise.all([
    prisma.review.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, fromName: true, fromRole: true, toRole: true, rating: true, isPrivate: true, comment: true, date: true },
    }),
    prisma.review.count(),
  ]);

  return { reviews, totalReviews };
}

export async function getCredentialDetails() {
  await requireAdmin();

  const [credentials, totalCredentials, verifiedCredentials] = await Promise.all([
    prisma.credential.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        type: true,
        name: true,
        number: true,
        issuedBy: true,
        expiresAt: true,
        verified: true,
        createdAt: true,
        worker: { select: { firstName: true, lastName: true, specialty: true } },
      },
    }),
    prisma.credential.count(),
    prisma.credential.count({ where: { verified: true } }),
  ]);

  return { credentials, totalCredentials, verifiedCredentials };
}

export async function getUnclaimedClinicDetails() {
  await requireAdmin();

  const [clinics, totalUnclaimed] = await Promise.all([
    prisma.clinicProfile.findMany({
      where: { claimed: false },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        location: true,
        address: true,
        phone: true,
        email: true,
        createdAt: true,
      },
    }),
    prisma.clinicProfile.count({ where: { claimed: false } }),
  ]);

  return { clinics, totalUnclaimed };
}
