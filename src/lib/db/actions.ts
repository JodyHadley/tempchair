"use server";

import { prisma } from "./prisma";
import { revalidatePath } from "next/cache";
import { Resend } from "resend";
import { pickFields, WORKER_EDITABLE_FIELDS, CLINIC_EDITABLE_FIELDS } from "@/lib/profile-fields";
import { normalizeWebsiteUrl } from "@/lib/safe-url";
import {
  AuthError,
  authFailure,
  requireAdmin,
  requireClinic,
  requireSession,
  requireWorker,
} from "@/lib/auth/session";
import { escapeHtml } from "@/lib/escape-html";
import { emailLogoHtml } from "@/lib/email/logo";
import { emailReplyTo } from "@/lib/email/core";
import { notifyMatchingWorkers, workerEmailSuppressed } from "@/lib/email/deliver";
import { applicationGuardError, expiredOpenJobsWhere } from "@/lib/jobs/expiration";
import { getFeatureFlags, featureDisabledResult } from "@/lib/feature-flags/store";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags/keys";

export async function getWorkerDashboardData(workerId: string) {
  await requireWorker(workerId);

  const [workerRow, applications, reviews, reviewsGiven, credentials] = await Promise.all([
    prisma.workerProfile.findUnique({ where: { id: workerId } }),
    prisma.application.findMany({
      where: { workerId },
      include: {
        job: { include: { clinic: true } },
        messages: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.review.findMany({
      where: { toWorkerId: workerId, isPrivate: false },
      include: { job: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.review.findMany({
      where: { fromWorkerId: workerId },
      include: { job: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.credential.findMany({
      where: { workerId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  let emailSuppressed = false;
  let worker: Omit<NonNullable<typeof workerRow>, "unsubscribeToken"> | null = null;
  if (workerRow) {
    const { unsubscribeToken: _unsubscribeToken, ...rest } = workerRow;
    worker = rest;
    emailSuppressed = await workerEmailSuppressed(workerRow.email);
  }

  const featureFlags = await getFeatureFlags().catch(() => ({ ...DEFAULT_FEATURE_FLAGS }));

  return {
    worker,
    applications: featureFlags.messages
      ? applications
      : applications.map((application) => ({ ...application, messages: [] })),
    reviews: featureFlags.reviews ? reviews : [],
    reviewsGiven: featureFlags.reviews ? reviewsGiven : [],
    credentials: featureFlags.credentials ? credentials : [],
    emailSuppressed,
    featureFlags,
  };
}

export async function getClinicDashboardData(clinicId: string) {
  await requireClinic(clinicId);

  const [clinicRow, jobs, reviews, reviewsGiven] = await Promise.all([
    prisma.clinicProfile.findUnique({ where: { id: clinicId } }),
    prisma.jobPosting.findMany({
      where: { clinicId },
      include: {
        applications: {
          include: {
            worker: {
              include: {
                credentials: {
                  select: {
                    id: true,
                    type: true,
                    name: true,
                    verified: true,
                    expiresAt: true,
                    fileUrl: true,
                  },
                  orderBy: { createdAt: "desc" },
                  take: 12,
                },
              },
            },
            messages: { orderBy: { createdAt: "asc" } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    // Reviews received: only show public reviews (private worker reviews of clinics
    // should only be visible to other workers, not to the clinic themselves)
    prisma.review.findMany({
      where: { toClinicId: clinicId, isPrivate: false },
      include: { job: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.review.findMany({
      where: { fromClinicId: clinicId },
      include: { job: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  let emailSuppressed = false;
  let clinic: Omit<NonNullable<typeof clinicRow>, "unsubscribeToken"> | null = null;
  if (clinicRow) {
    const { unsubscribeToken: _unsubscribeToken, ...rest } = clinicRow;
    clinic = rest;
    emailSuppressed = await workerEmailSuppressed(clinicRow.email);
  }

  // Determine premium status (paid OR trial active)
  const isPremium = clinic
    ? clinic.premiumTier ||
      (clinic.premiumTrialEndsAt !== null && new Date(clinic.premiumTrialEndsAt) > new Date())
    : false;

  const trialDaysLeft = clinic?.premiumTrialEndsAt && !clinic.premiumTier
    ? Math.max(0, Math.ceil((new Date(clinic.premiumTrialEndsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : null;

  // Market rate insights (premium only)
  let marketRates = null;
  let marketName = "";
  if (isPremium) {
    // Define market regions by state abbreviation
    const marketRegions: Record<string, string> = {
      ID: "Southwest Idaho (Treasure Valley)",
      WA: "Washington",
      OR: "Oregon",
      UT: "Utah",
      MT: "Montana",
    };

    // Extract state from clinic location (e.g., "Boise, ID" → "ID")
    const stateMatch = clinic!.location.match(/,\s*([A-Z]{2})$/);
    const state = stateMatch?.[1] || "";
    marketName = marketRegions[state] || clinic!.location;

    // Get all clinics in the same state
    const localClinics = await prisma.clinicProfile.findMany({
      where: {
        id: { not: clinicId },
        location: { contains: state ? `, ${state}` : clinic!.location },
      },
      select: { id: true },
    });
    const localClinicIds = localClinics.map((c) => c.id);

    // Get jobs from local clinics only
    const localJobs = await prisma.jobPosting.findMany({
      where: { clinicId: { in: localClinicIds } },
      select: { type: true, rate: true },
    });

    // Parse rate strings like "$45–55/hr" → average of 45 and 55
    function parseRate(rateStr: string): number | null {
      const nums = rateStr.match(/\d+/g);
      if (!nums || nums.length === 0) return null;
      const values = nums.map(Number);
      return values.reduce((a, b) => a + b, 0) / values.length;
    }

    const byType: Record<string, number[]> = {};
    for (const j of localJobs) {
      const parsed = parseRate(j.rate);
      if (parsed !== null) {
        if (!byType[j.type]) byType[j.type] = [];
        byType[j.type].push(parsed);
      }
    }

    marketRates = Object.entries(byType).map(([type, rates]) => ({
      type,
      avg: Math.round(rates.reduce((a, b) => a + b, 0) / rates.length),
      min: Math.round(Math.min(...rates)),
      max: Math.round(Math.max(...rates)),
      count: rates.length,
    }));
  }

  const featureFlags = await getFeatureFlags().catch(() => ({ ...DEFAULT_FEATURE_FLAGS }));

  const gatedJobs = jobs.map((job) => ({
    ...job,
    applications: job.applications.map((application) => ({
      ...application,
      messages: featureFlags.messages ? application.messages : [],
      worker: {
        ...application.worker,
        credentials: featureFlags.credentials ? application.worker.credentials : [],
      },
    })),
  }));

  return {
    clinic,
    jobs: gatedJobs,
    reviews: featureFlags.reviews ? reviews : [],
    reviewsGiven: featureFlags.reviews ? reviewsGiven : [],
    marketRates,
    marketName,
    isPremium,
    trialDaysLeft,
    emailSuppressed,
    featureFlags,
  };
}

export async function updateReview(
  reviewId: string,
  data: {
    rating: number;
    comment: string;
    isPrivate: boolean;
  },
) {
  try {
  const disabled = await featureDisabledResult("reviews");
  if (disabled) return disabled;
  const session = await requireSession();
  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) return { success: false, error: "Review not found." };
  const owns =
    (session.role === "worker" && existing.fromWorkerId === session.profileId) ||
    (session.role === "clinic" && existing.fromClinicId === session.profileId) ||
    session.isAdmin;
  if (!owns) return { success: false, error: "You can only edit your own reviews." };

  const review = await prisma.review.update({
    where: { id: reviewId },
    data: {
      rating: data.rating,
      comment: data.comment,
      isPrivate: data.isPrivate,
    },
  });

  // Recalculate target's average rating
  if (review.toWorkerId) {
    const reviews = await prisma.review.findMany({
      where: { toWorkerId: review.toWorkerId },
      select: { rating: true },
    });
    const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    await prisma.workerProfile.update({
      where: { id: review.toWorkerId },
      data: { rating: Math.round(avg * 10) / 10, reviewCount: reviews.length },
    });
  }

  if (review.toClinicId) {
    const reviews = await prisma.review.findMany({
      where: { toClinicId: review.toClinicId },
      select: { rating: true },
    });
    const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    await prisma.clinicProfile.update({
      where: { id: review.toClinicId },
      data: { rating: Math.round(avg * 10) / 10, reviewCount: reviews.length },
    });
  }

  revalidatePath("/dashboard");
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

export async function updateWorkerProfile(
  workerId: string,
  data: {
    firstName: string;
    lastName: string;
    specialty: "Hygienist" | "Assistant" | "Dentist";
    location: string;
    bio: string;
    experience: string;
    hourlyRate: string;
    availability: string;
    certifications: string[];
  },
) {
  try {
  await requireWorker(workerId);
  const initials = (data.firstName[0] + data.lastName[0]).toUpperCase();

  const safe = pickFields(data, WORKER_EDITABLE_FIELDS);
  await prisma.workerProfile.update({
    where: { id: workerId },
    data: {
      ...(safe as Pick<typeof data, (typeof WORKER_EDITABLE_FIELDS)[number]>),
      initials,
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/workers");
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

export async function updateClinicProfile(
  clinicId: string,
  data: {
    name: string;
    contactName: string;
    email: string;
    location: string;
    address: string;
    phone: string;
    website?: string | null;
    description: string;
  },
) {
  try {
  await requireClinic(clinicId);
  const initials = data.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const safe = pickFields(data, CLINIC_EDITABLE_FIELDS);
  if ("website" in safe) {
    const website = normalizeWebsiteUrl(safe.website);
    if (website === undefined) {
      return { success: false, error: "Website must be a valid http:// or https:// URL." };
    }
    safe.website = website;
  }
  await prisma.clinicProfile.update({
    where: { id: clinicId },
    data: {
      ...(safe as Pick<typeof data, (typeof CLINIC_EDITABLE_FIELDS)[number]>),
      initials,
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/clinics");
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

export async function submitReview(data: {
  fromWorkerId?: string;
  fromClinicId?: string;
  fromRole: "worker" | "clinic";
  fromName: string;
  toWorkerId?: string;
  toClinicId?: string;
  toRole: "worker" | "clinic";
  rating: number;
  comment: string;
  jobId: string;
  isPrivate: boolean;
}) {
  try {
  const disabled = await featureDisabledResult("reviews");
  if (disabled) return disabled;
  const session = await requireSession();
  if (session.role === "worker") {
    if (data.fromWorkerId !== session.profileId || data.fromRole !== "worker") {
      return { success: false, error: "Unauthorized." };
    }
  } else if (session.role === "clinic") {
    if (data.fromClinicId !== session.profileId || data.fromRole !== "clinic") {
      return { success: false, error: "Unauthorized." };
    }
  } else if (!session.isAdmin) {
    return { success: false, error: "Unauthorized." };
  }

  // Derive display name from DB profile
  let fromName = data.fromName;
  if (session.role === "worker" && session.profileId) {
    const w = await prisma.workerProfile.findUnique({
      where: { id: session.profileId },
      select: { firstName: true, lastName: true },
    });
    if (w) fromName = `${w.firstName} ${w.lastName}`;
  } else if (session.role === "clinic" && session.profileId) {
    const c = await prisma.clinicProfile.findUnique({
      where: { id: session.profileId },
      select: { name: true },
    });
    if (c) fromName = c.name;
  }

  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  await prisma.review.create({
    data: {
      fromWorkerId: data.fromWorkerId || null,
      fromClinicId: data.fromClinicId || null,
      fromRole: data.fromRole,
      fromName,
      toWorkerId: data.toWorkerId || null,
      toClinicId: data.toClinicId || null,
      toRole: data.toRole,
      rating: data.rating,
      comment: data.comment,
      date: dateStr,
      jobId: data.jobId,
      isPrivate: data.isPrivate,
    },
  });

  // Update review count and recalculate average rating for the target
  if (data.toWorkerId) {
    const reviews = await prisma.review.findMany({
      where: { toWorkerId: data.toWorkerId },
      select: { rating: true },
    });
    const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    await prisma.workerProfile.update({
      where: { id: data.toWorkerId },
      data: { rating: Math.round(avg * 10) / 10, reviewCount: reviews.length },
    });
  }

  if (data.toClinicId) {
    const reviews = await prisma.review.findMany({
      where: { toClinicId: data.toClinicId },
      select: { rating: true },
    });
    const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    await prisma.clinicProfile.update({
      where: { id: data.toClinicId },
      data: { rating: Math.round(avg * 10) / 10, reviewCount: reviews.length },
    });
  }

  revalidatePath("/dashboard");
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

// ── Job Posting ─────────────────────────────────────────────

export async function createJobPosting(data: {
  clinicId: string;
  title: string;
  type: "Hygienist" | "Assistant" | "Dentist";
  startDate: string;
  endDate: string;
  hours: string;
  rate: string;
  description: string;
}) {
  try {
  await requireClinic(data.clinicId);
  const start = new Date(data.startDate);
  const end = new Date(data.endDate);

  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const dates = `${fmt(start)} – ${fmt(end)}`;

  // Expires at the end date or 30 days from now, whichever comes first
  const thirtyDays = new Date();
  thirtyDays.setDate(thirtyDays.getDate() + 30);
  const expiresAt = end < thirtyDays ? end : thirtyDays;

  const created = await prisma.jobPosting.create({
    data: {
      clinicId: data.clinicId,
      title: data.title,
      type: data.type,
      dates,
      startDate: start,
      endDate: end,
      hours: data.hours,
      rate: data.rate,
      description: data.description,
      posted: "Just now",
      status: "open",
      expiresAt,
    },
    select: { id: true },
  });

  revalidatePath("/dashboard");
  revalidatePath("/jobs");
  try {
    await notifyMatchingWorkers(created.id);
  } catch (emailError) {
    console.error("Job-match email notification failed:", emailError instanceof Error ? emailError.message : emailError);
  }
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

export async function updateJobPosting(
  jobId: string,
  data: {
    title: string;
    type: "Hygienist" | "Assistant" | "Dentist";
    startDate: string;
    endDate: string;
    hours: string;
    rate: string;
    description: string;
    status: "open" | "filled" | "completed" | "cancelled";
  },
) {
  try {
  const session = await requireClinic();
  const existingJob = await prisma.jobPosting.findUnique({
    where: { id: jobId },
    select: { clinicId: true },
  });
  if (!existingJob || existingJob.clinicId !== session.profileId) {
    return { success: false, error: "You can only update your own positions." };
  }

  const start = new Date(data.startDate);
  const end = new Date(data.endDate);

  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const dates = `${fmt(start)} – ${fmt(end)}`;

  const thirtyDays = new Date();
  thirtyDays.setDate(thirtyDays.getDate() + 30);
  const expiresAt = end < thirtyDays ? end : thirtyDays;

  await prisma.jobPosting.update({
    where: { id: jobId },
    data: {
      title: data.title,
      type: data.type,
      dates,
      startDate: start,
      endDate: end,
      hours: data.hours,
      rate: data.rate,
      description: data.description,
      status: data.status,
      expiresAt,
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/jobs");
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

// ── Applications ────────────────────────────────────────────

export async function applyToJob(data: {
  jobId: string;
  workerId: string;
  coverNote: string;
}) {
  try {
  await requireWorker(data.workerId);
  // Check for duplicate application
  const existing = await prisma.application.findFirst({
    where: { jobId: data.jobId, workerId: data.workerId },
  });
  if (existing) {
    return { success: false, error: "You've already applied to this position." };
  }

  // Verify job is still open and has not expired
  const job = await prisma.jobPosting.findUnique({ where: { id: data.jobId } });
  if (!job || applicationGuardError(job)) {
    return { success: false, error: "This position is no longer accepting applications." };
  }

  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  await prisma.application.create({
    data: {
      jobId: data.jobId,
      workerId: data.workerId,
      coverNote: data.coverNote,
      appliedDate: dateStr,
      status: "pending",
    },
  });

  // Email notification to clinic about new application
  try {
    const worker = await prisma.workerProfile.findUnique({
      where: { id: data.workerId },
      select: { firstName: true, lastName: true, specialty: true },
    });
    const clinic = await prisma.clinicProfile.findUnique({
      where: { id: job.clinicId },
      select: { email: true, name: true },
    });

    if (clinic?.email && worker && process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: "TempChair <noreply@notifications.tempchair.com>",
        to: clinic.email,
        replyTo: emailReplyTo(),
        subject: `New applicant for ${job.title} — TempChair`,
        html: `
          <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
            ${emailLogoHtml()}
            <h2 style="color: #1a7a6d; margin-bottom: 4px;">New Application Received</h2>
            <p style="color: #666; margin-top: 0;">For: <strong>${escapeHtml(job.title)}</strong> (${escapeHtml(job.dates)})</p>
            <div style="background: #f5f5f5; border-radius: 8px; padding: 16px; margin: 16px 0;">
              <p style="margin: 0 0 8px 0; font-weight: 600;">${escapeHtml(worker.firstName)} ${escapeHtml(worker.lastName)}</p>
              <p style="margin: 0 0 8px 0; font-size: 13px; color: #1a7a6d;">${escapeHtml(worker.specialty)}</p>
              <p style="margin: 0; font-size: 13px; color: #888;">Cover note:</p>
              <p style="margin: 4px 0 0 0; font-size: 14px;">"${escapeHtml(data.coverNote)}"</p>
            </div>
            <a href="https://tempchair.com/dashboard" style="display: inline-block; background: #1a7a6d; color: white; padding: 10px 24px; border-radius: 6px; text-decoration: none; font-weight: 500;">Review Application</a>
            <p style="color: #999; font-size: 12px; margin-top: 24px;">You received this because you have an open position on TempChair.</p>
          </div>
        `,
      });
    }
  } catch (emailError) {
    console.error("Application email notification failed:", emailError);
  }

  revalidatePath("/dashboard");
  revalidatePath("/jobs");
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

export async function withdrawApplication(applicationId: string, workerId: string) {
  try {
  await requireWorker(workerId);
  const app = await prisma.application.findUnique({ where: { id: applicationId } });
  if (!app || app.workerId !== workerId) {
    return { success: false, error: "Application not found." };
  }
  if (app.status !== "pending") {
    return { success: false, error: "Only pending applications can be withdrawn." };
  }

  await prisma.application.update({
    where: { id: applicationId },
    data: { status: "withdrawn" },
  });

  revalidatePath("/dashboard");
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

/**
 * Clinic accepts or declines a pending application.
 * Does not auto-fill the job or auto-reject other applicants (v1).
 */
export async function respondToApplication(data: {
  applicationId: string;
  clinicId: string;
  decision: "accepted" | "rejected";
}) {
  try {
  await requireClinic(data.clinicId);
  const app = await prisma.application.findUnique({
    where: { id: data.applicationId },
    include: {
      job: true,
      worker: { select: { email: true, firstName: true, lastName: true } },
    },
  });

  if (!app) {
    return { success: false, error: "Application not found." };
  }
  if (app.job.clinicId !== data.clinicId) {
    return { success: false, error: "You can only respond to applications for your positions." };
  }
  if (app.status !== "pending") {
    return { success: false, error: "Only pending applications can be accepted or declined." };
  }

  await prisma.application.update({
    where: { id: data.applicationId },
    data: { status: data.decision },
  });

  // Notify worker via email
  try {
    const clinic = await prisma.clinicProfile.findUnique({
      where: { id: data.clinicId },
      select: { name: true },
    });

    if (app.worker.email && process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const accepted = data.decision === "accepted";
      const workerName = app.worker.firstName;
      const clinicName = clinic?.name ?? "the clinic";

      await resend.emails.send({
        from: "TempChair <noreply@notifications.tempchair.com>",
        to: app.worker.email,
        replyTo: emailReplyTo(),
        subject: accepted
          ? `You're confirmed for ${app.job.title} — TempChair`
          : `Update on your application for ${app.job.title} — TempChair`,
        html: accepted
          ? `
          <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
            ${emailLogoHtml()}
            <h2 style="color: #1a7a6d; margin-bottom: 4px;">You're accepted!</h2>
            <p style="color: #666; margin-top: 0;">Hi ${escapeHtml(workerName)}, great news — <strong>${escapeHtml(clinicName)}</strong> accepted your application.</p>
            <div style="background: #f5f5f5; border-radius: 8px; padding: 16px; margin: 16px 0;">
              <p style="margin: 0 0 8px 0; font-weight: 600;">${escapeHtml(app.job.title)}</p>
              <p style="margin: 0; font-size: 13px; color: #666;">${escapeHtml(app.job.dates)} · ${escapeHtml(app.job.hours)}</p>
              <p style="margin: 8px 0 0 0; font-size: 13px; color: #1a7a6d; font-weight: 600;">${escapeHtml(app.job.rate)}</p>
            </div>
            <p style="color: #666; font-size: 14px;">Message the clinic from your dashboard to confirm details.</p>
            <a href="https://tempchair.com/dashboard" style="display: inline-block; background: #1a7a6d; color: white; padding: 10px 24px; border-radius: 6px; text-decoration: none; font-weight: 500; margin-top: 8px;">View Dashboard</a>
            <p style="color: #999; font-size: 12px; margin-top: 24px;">You received this because you applied on TempChair.</p>
          </div>
        `
          : `
          <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
            ${emailLogoHtml()}
            <h2 style="color: #333; margin-bottom: 4px;">Application update</h2>
            <p style="color: #666; margin-top: 0;">Hi ${escapeHtml(workerName)}, <strong>${escapeHtml(clinicName)}</strong> went with another professional for this shift.</p>
            <div style="background: #f5f5f5; border-radius: 8px; padding: 16px; margin: 16px 0;">
              <p style="margin: 0 0 8px 0; font-weight: 600;">${escapeHtml(app.job.title)}</p>
              <p style="margin: 0; font-size: 13px; color: #666;">${escapeHtml(app.job.dates)}</p>
            </div>
            <p style="color: #666; font-size: 14px;">There are other open positions nearby — keep applying.</p>
            <a href="https://tempchair.com/jobs" style="display: inline-block; background: #1a7a6d; color: white; padding: 10px 24px; border-radius: 6px; text-decoration: none; font-weight: 500; margin-top: 8px;">Browse Jobs</a>
            <p style="color: #999; font-size: 12px; margin-top: 24px;">You received this because you applied on TempChair.</p>
          </div>
        `,
      });
    }
  } catch (emailError) {
    console.error("Application response email failed:", emailError);
  }

  revalidatePath("/dashboard");
  revalidatePath("/jobs");
  return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

/**
 * Clinic marks a job filled, completed, or cancelled.
 * Optionally declines remaining pending applicants when marking filled.
 */
export async function updateJobStatus(data: {
  jobId: string;
  clinicId: string;
  status: "open" | "filled" | "completed" | "cancelled";
  rejectRemainingPending?: boolean;
}) {
  try {
  await requireClinic(data.clinicId);
  const job = await prisma.jobPosting.findUnique({
    where: { id: data.jobId },
    select: { id: true, clinicId: true, status: true, title: true },
  });

  if (!job) {
    return { success: false, error: "Position not found." };
  }
  if (job.clinicId !== data.clinicId) {
    return { success: false, error: "You can only update your own positions." };
  }

  await prisma.jobPosting.update({
    where: { id: data.jobId },
    data: { status: data.status },
  });

  let rejectedCount = 0;
  if (data.status === "filled" && data.rejectRemainingPending) {
    const pending = await prisma.application.findMany({
      where: { jobId: data.jobId, status: "pending" },
      include: {
        worker: { select: { email: true, firstName: true } },
      },
    });

    if (pending.length > 0) {
      await prisma.application.updateMany({
        where: { jobId: data.jobId, status: "pending" },
        data: { status: "rejected" },
      });
      rejectedCount = pending.length;

      if (process.env.RESEND_API_KEY) {
        const clinic = await prisma.clinicProfile.findUnique({
          where: { id: data.clinicId },
          select: { name: true },
        });
        const resend = new Resend(process.env.RESEND_API_KEY);
        for (const app of pending) {
          if (!app.worker.email) continue;
          try {
            await resend.emails.send({
              from: "TempChair <noreply@notifications.tempchair.com>",
              to: app.worker.email,
              replyTo: emailReplyTo(),
              subject: `Update on your application for ${job.title} — TempChair`,
              html: `
                <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
                  ${emailLogoHtml()}
                  <h2 style="color: #333; margin-bottom: 4px;">Application update</h2>
                  <p style="color: #666; margin-top: 0;">Hi ${escapeHtml(app.worker.firstName)}, <strong>${escapeHtml(clinic?.name ?? "the clinic")}</strong> filled this position.</p>
                  <div style="background: #f5f5f5; border-radius: 8px; padding: 16px; margin: 16px 0;">
                    <p style="margin: 0; font-weight: 600;">${escapeHtml(job.title)}</p>
                  </div>
                  <p style="color: #666; font-size: 14px;">Browse other open shifts nearby.</p>
                  <a href="https://tempchair.com/jobs" style="display: inline-block; background: #1a7a6d; color: white; padding: 10px 24px; border-radius: 6px; text-decoration: none; font-weight: 500; margin-top: 8px;">Browse Jobs</a>
                </div>
              `,
            });
          } catch (emailError) {
            console.error("Fill-position decline email failed:", emailError);
          }
        }
      }
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/jobs");
  return { success: true, rejectedCount };
  } catch (err) {
    return authFailure(err);
  }
}

export async function expireOldJobs() {
  await requireAdmin();
  const now = new Date();
  await prisma.jobPosting.updateMany({
    where: expiredOpenJobsWhere(now),
    data: { status: "cancelled" },
  });
}
