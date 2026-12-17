"use server";

import { prisma } from "./prisma";
import { createClient } from "@supabase/supabase-js";
import { requireSession } from "@/lib/auth/session";
import { isAdminUser } from "@/lib/auth/admin";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { getClientIp, limitAll, RULES } from "@/lib/security/rate-limit";
import { verifyTurnstileFromForm } from "@/lib/security/turnstile";
import { clearPendingEmail, getPendingEmail, setPendingEmail } from "@/lib/auth/pending-email";
import type { AuthActionResult } from "@/lib/auth/action-result";

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

// ── Email/password sign-up, sign-in, resend (Phase 1) ───────
//
// Contract (shared with frontend):
// - Sign-up and resend read the Turnstile token from FormData field "cf-turnstile-response".
// - Failures: { ok: false, code, retryAfter? } with codes captcha_failed, rate_limited
//   (retryAfter in seconds), invalid_input, email_not_confirmed (sign-in).
// - A sign-up for an email that already exists returns { ok: true } and goes to the same
//   check-email page, so the form cannot be used to discover registered emails.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SPECIALTIES = ["Hygienist", "Assistant", "Dentist"] as const;
type Specialty = (typeof SPECIALTIES)[number];

function field(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://tempchair.com").replace(/\/$/, "");
}

async function findAuthUserByEmail(email: string) {
  const supabase = getAdminClient();
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const match = data.users.find((u) => (u.email ?? "").trim().toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 1000) return null;
  }
}

/**
 * Create a worker or clinic account that must confirm its email before signing in.
 *
 * FormData fields:
 *   role: "worker" | "clinic"
 *   email, password
 *   worker: firstName, lastName, specialty
 *   clinic: clinicName, contactName
 *   cf-turnstile-response: Turnstile token
 *
 * Uses the service-role admin API with email_confirm: false, then asks Supabase to send
 * its "Confirm signup" email via auth.resend(). The profile row is created right away;
 * the account simply cannot sign in until the email is confirmed.
 */
export async function signUpWithEmail(formData: FormData): Promise<AuthActionResult> {
  const ip = await getClientIp();

  const captcha = await verifyTurnstileFromForm(formData, ip);
  if (captcha === "failed") return { ok: false, code: "captcha_failed" };

  const role = field(formData, "role");
  const email = field(formData, "email").toLowerCase();
  const passwordRaw = formData.get("password");
  const password = typeof passwordRaw === "string" ? passwordRaw : "";

  if (role !== "worker" && role !== "clinic") return { ok: false, code: "invalid_input" };
  if (!EMAIL_RE.test(email) || email.length > 254) return { ok: false, code: "invalid_input" };
  if (password.length < 8 || password.length > 128) return { ok: false, code: "invalid_input" };

  let profileData:
    | { role: "worker"; firstName: string; lastName: string; specialty: Specialty; name: string; initials: string }
    | { role: "clinic"; clinicName: string; contactName: string; name: string; initials: string };

  if (role === "worker") {
    const firstName = field(formData, "firstName");
    const lastName = field(formData, "lastName");
    const specialty = field(formData, "specialty") || "Hygienist";
    if (!firstName || !lastName || firstName.length > 100 || lastName.length > 100) {
      return { ok: false, code: "invalid_input" };
    }
    if (!(SPECIALTIES as readonly string[]).includes(specialty)) return { ok: false, code: "invalid_input" };
    profileData = {
      role: "worker",
      firstName,
      lastName,
      specialty: specialty as Specialty,
      name: `${firstName} ${lastName}`,
      initials: (firstName[0] + lastName[0]).toUpperCase(),
    };
  } else {
    const clinicName = field(formData, "clinicName");
    const contactName = field(formData, "contactName");
    if (!clinicName || !contactName || clinicName.length > 200 || contactName.length > 200) {
      return { ok: false, code: "invalid_input" };
    }
    profileData = {
      role: "clinic",
      clinicName,
      contactName,
      name: clinicName,
      initials:
        clinicName
          .split(" ")
          .map((w) => w[0])
          .join("")
          .slice(0, 2)
          .toUpperCase() || "??",
    };
  }

  const rl = await limitAll([
    { rule: RULES.signupIp, value: ip },
    { rule: RULES.signupEmail, value: email },
  ]);
  if (!rl.allowed) return { ok: false, code: "rate_limited", retryAfter: rl.retryAfter };

  const supabase = getAdminClient();
  const profileId = crypto.randomUUID();

  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: false,
    user_metadata: {
      role: profileData.role,
      profileId,
      name: profileData.name,
      initials: profileData.initials,
    },
  });

  if (authError) {
    const exists =
      authError.code === "email_exists" ||
      /already (been )?registered|already exists/i.test(authError.message);
    if (exists) {
      // Do not reveal that the email is taken. If the existing account is still
      // unconfirmed, re-send its confirmation email (Supabase throttles this itself).
      try {
        const existing = await findAuthUserByEmail(email);
        if (existing && !existing.email_confirmed_at) {
          await supabase.auth.resend({ type: "signup", email });
        }
      } catch (err) {
        console.error("Existing-account resend check failed:", err instanceof Error ? err.message : err);
      }
      await setPendingEmail(email);
      return { ok: true, redirectTo: "/sign-up/check-email" };
    }
    console.error("Sign-up createUser error:", authError.message);
    return { ok: false, code: "server_error" };
  }

  const authUserId = authData.user.id;
  try {
    if (profileData.role === "worker") {
      await prisma.workerProfile.create({
        data: {
          id: profileId,
          authUserId,
          email,
          firstName: profileData.firstName,
          lastName: profileData.lastName,
          initials: profileData.initials,
          specialty: profileData.specialty,
          location: "",
          bio: "",
          experience: "",
          certifications: [],
          availability: "",
          hourlyRate: "",
        },
      });
    } else {
      await prisma.clinicProfile.create({
        data: {
          id: profileId,
          authUserId,
          email,
          name: profileData.clinicName,
          contactName: profileData.contactName,
          initials: profileData.initials,
          location: "",
          address: "",
          phone: "",
          description: "",
          claimed: true,
          premiumTrialEndsAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        },
      });
    }
  } catch (dbError) {
    console.error("Profile creation error after sign-up:", dbError);
    // Roll back the auth user so the email can try again.
    await supabase.auth.admin.deleteUser(authUserId).catch(() => {});
    return { ok: false, code: "server_error" };
  }

  // Send Supabase's "Confirm signup" email. Link target is set in the email template.
  const { error: sendError } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${siteUrl()}/auth/confirm` },
  });
  if (sendError) {
    console.error("Confirmation email send failed:", sendError.message);
    // Account exists; the user can use Resend on the check-email page.
  }

  await setPendingEmail(email);
  return { ok: true, redirectTo: "/sign-up/check-email" };
}

/**
 * Resend the confirmation email for the address in the pending-email cookie.
 * FormData: cf-turnstile-response. Always returns { ok: true } unless the CAPTCHA fails,
 * so it cannot be used to probe accounts. Limited to 1 per 60s per email, plus per IP.
 */
export async function resendConfirmation(formData: FormData): Promise<AuthActionResult> {
  const ip = await getClientIp();
  const captcha = await verifyTurnstileFromForm(formData, ip);
  if (captcha === "failed") return { ok: false, code: "captcha_failed" };

  const email = await getPendingEmail();
  const rl = await limitAll([
    { rule: RULES.resendIp, value: ip },
    ...(email ? [{ rule: RULES.resendEmail, value: email }] : []),
  ]);
  if (!rl.allowed || !email) return { ok: true };

  try {
    const supabase = getAdminClient();
    const existing = await findAuthUserByEmail(email);
    if (existing && !existing.email_confirmed_at) {
      const { error } = await supabase.auth.resend({ type: "signup", email });
      if (error) console.error("Resend confirmation failed:", error.message);
    }
  } catch (err) {
    console.error("Resend confirmation error:", err instanceof Error ? err.message : err);
  }
  return { ok: true };
}

/**
 * Server-side email/password sign-in with per-IP and per-email rate limiting.
 * FormData: email, password. Sets the Supabase session cookies on success.
 */
export async function signInWithPassword(formData: FormData): Promise<AuthActionResult> {
  const email = field(formData, "email").toLowerCase();
  const passwordRaw = formData.get("password");
  const password = typeof passwordRaw === "string" ? passwordRaw : "";
  if (!email || !password) return { ok: false, code: "invalid_input" };

  const ip = await getClientIp();
  const rl = await limitAll([
    { rule: RULES.loginIp, value: ip },
    { rule: RULES.loginEmail, value: email },
  ]);
  if (!rl.allowed) return { ok: false, code: "rate_limited", retryAfter: rl.retryAfter };

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") return { ok: false, code: "email_not_confirmed" };
    return { ok: false, code: "invalid_credentials" };
  }

  await clearPendingEmail();
  const isAdmin = data.user ? isAdminUser(data.user) : false;
  return { ok: true, redirectTo: isAdmin ? "/admin" : "/dashboard" };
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
