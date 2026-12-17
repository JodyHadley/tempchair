"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { createClient } from "@supabase/supabase-js";
import { requireSession } from "@/lib/auth/session";
import { SIGNUP_EMAIL_COOKIE, type AuthFailure, type ResendConfirmationResult } from "@/lib/auth/contract";

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

export async function createWorkerAccount(data: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  specialty: "Hygienist" | "Assistant" | "Dentist";
}) {
  const supabase = getAdminClient();

  // Create a placeholder profile ID first
  const profileId = crypto.randomUUID();
  const initials = (data.firstName[0] + data.lastName[0]).toUpperCase();
  const name = `${data.firstName} ${data.lastName}`;

  // Create Supabase auth user
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email: data.email,
    password: data.password,
    email_confirm: true,
    user_metadata: {
      role: "worker",
      profileId,
      name,
      initials,
    },
  });

  if (authError) {
    if (authError.message.includes("already been registered")) {
      return { success: false, error: "An account with this email already exists. Try signing in." };
    }
    return { success: false, error: authError.message };
  }

  // Create worker profile in database
  try {
    await prisma.workerProfile.create({
      data: {
        id: profileId,
        authUserId: authData.user.id,
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        initials,
        specialty: data.specialty,
        location: "",
        bio: "",
        experience: "",
        certifications: [],
        availability: "",
        hourlyRate: "",
      },
    });
  } catch (dbError) {
    console.error("Worker profile creation error:", dbError);
    return { success: false, error: "Account created but profile setup failed. Please contact support." };
  }

  return { success: true };
}

export async function createClinicAccount(data: {
  email: string;
  password: string;
  clinicName: string;
  contactName: string;
}) {
  const supabase = getAdminClient();

  const profileId = crypto.randomUUID();
  const initials = data.clinicName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Create Supabase auth user
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email: data.email,
    password: data.password,
    email_confirm: true,
    user_metadata: {
      role: "clinic",
      profileId,
      name: data.clinicName,
      initials,
    },
  });

  if (authError) {
    if (authError.message.includes("already been registered")) {
      return { success: false, error: "An account with this email already exists. Try signing in." };
    }
    return { success: false, error: authError.message };
  }

  // Create clinic profile in database
  try {
    await prisma.clinicProfile.create({
      data: {
        id: profileId,
        authUserId: authData.user.id,
        email: data.email,
        name: data.clinicName,
        contactName: data.contactName,
        initials,
        location: "",
        address: "",
        phone: "",
        description: "",
        claimed: true,
        premiumTrialEndsAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      },
    });
  } catch (dbError) {
    console.error("Clinic profile creation error:", dbError);
    return { success: false, error: "Account created but profile setup failed. Please contact support." };
  }

  return { success: true };
}

// ── Google OAuth Profile Setup ─────────────────────────────

export async function createProfileForGoogleUser(data: {
  authUserId: string;
  email: string;
  role: "worker" | "clinic";
  firstName?: string;
  lastName?: string;
  specialty?: "Hygienist" | "Assistant" | "Dentist";
  clinicName?: string;
  contactName?: string;
}) {
  // Must be signed in as the same auth user completing profile setup
  const session = await requireSession();
  if (session.authUserId !== data.authUserId) {
    return { success: false, error: "Unauthorized profile setup." };
  }
  if (session.email && data.email && session.email.toLowerCase() !== data.email.toLowerCase()) {
    return { success: false, error: "Email mismatch." };
  }

  const supabase = getAdminClient();
  const profileId = crypto.randomUUID();

  try {
    if (data.role === "worker") {
      const firstName = data.firstName || "";
      const lastName = data.lastName || "";
      const initials = ((firstName[0] || "") + (lastName[0] || "")).toUpperCase() || "??";
      const name = `${firstName} ${lastName}`.trim();

      await prisma.workerProfile.create({
        data: {
          id: profileId,
          authUserId: data.authUserId,
          email: data.email,
          firstName,
          lastName,
          initials,
          specialty: data.specialty || "Hygienist",
          location: "",
          bio: "",
          experience: "",
          certifications: [],
          availability: "",
          hourlyRate: "",
        },
      });

      await supabase.auth.admin.updateUserById(data.authUserId, {
        user_metadata: { role: "worker", profileId, name, initials },
      });

      return { success: true, profileId, name, initials, role: "worker" as const };
    } else {
      const clinicName = data.clinicName || "";
      const initials = clinicName
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "??";

      await prisma.clinicProfile.create({
        data: {
          id: profileId,
          authUserId: data.authUserId,
          email: data.email,
          name: clinicName,
          contactName: data.contactName || "",
          initials,
          location: "",
          address: "",
          phone: "",
          description: "",
          claimed: true,
          premiumTrialEndsAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        },
      });

      await supabase.auth.admin.updateUserById(data.authUserId, {
        user_metadata: { role: "clinic", profileId, name: clinicName, initials },
      });

      return { success: true, profileId, name: clinicName, initials, role: "clinic" as const };
    }
  } catch (err) {
    console.error("Google profile creation error:", err);
    return { success: false, error: "Failed to create profile. Please try again." };
  }
}

// ── PLACEHOLDER: phase1/backend-hardening replaces these two exports ──
// They do not create users, send mail, verify Turnstile, or rate-limit.
// `signUp` only checks the form shape, stores the address in SIGNUP_EMAIL_COOKIE,
// and redirects so the confirmation page can be reviewed.

function textField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function signUp(formData: FormData): Promise<AuthFailure> {
  const role = textField(formData, "role");
  const email = textField(formData, "email");
  const password = textField(formData, "password");
  const fieldErrors: Record<string, string> = {};

  if (role === "worker") {
    if (!textField(formData, "firstName")) fieldErrors.firstName = "First name is required.";
    if (!textField(formData, "lastName")) fieldErrors.lastName = "Last name is required.";
  } else if (role === "clinic") {
    if (!textField(formData, "clinicName")) fieldErrors.clinicName = "Clinic name is required.";
    if (!textField(formData, "contactName")) fieldErrors.contactName = "Contact name is required.";
  } else {
    fieldErrors.role = "Choose an account type.";
  }
  if (!email.includes("@")) fieldErrors.email = "Enter a valid email address.";
  if (password.length < 8) fieldErrors.password = "Use at least 8 characters.";

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const captchaToken = textField(formData, "cf-turnstile-response");
  if (siteKey && !captchaToken) {
    return { ok: false, code: "captcha_failed" };
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, code: "invalid_input", fieldErrors };
  }

  const jar = await cookies();
  jar.set(SIGNUP_EMAIL_COOKIE, email, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL === "1",
    path: "/",
    maxAge: 60 * 30,
  });
  redirect("/sign-up/check-email");
}

export async function resendConfirmation(formData: FormData): Promise<ResendConfirmationResult> {
  // Backend reads `email` from this form, or SIGNUP_EMAIL_COOKIE on /sign-up/check-email,
  // and `cf-turnstile-response` when the site key is set.
  void textField(formData, "email");
  void textField(formData, "cf-turnstile-response");
  void (await cookies()).get(SIGNUP_EMAIL_COOKIE)?.value;
  return { ok: true };
}
