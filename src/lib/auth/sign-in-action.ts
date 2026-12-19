"use server";

import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { isAdminUser } from "@/lib/auth/admin";
import { getClientIp, limitAll, RULES } from "@/lib/security/rate-limit";
import { clearPendingEmail } from "@/lib/auth/pending-email";
import type { AuthFailure, SignInSuccess } from "@/lib/auth/contract";
import { safeReturnPath } from "@/lib/auth/safe-return-path";

export type SignInActionResult = SignInSuccess | AuthFailure;

export type SignInActionInput = {
  email: string;
  password: string;
  next?: string;
};

/**
 * Server-side email/password sign-in with per-IP and per-email rate limiting.
 * Sets the Supabase session cookies on success. No Turnstile here; rate limits cover it.
 */
export async function signInWithPassword(
  input: SignInActionInput,
): Promise<SignInActionResult> {
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input?.password === "string" ? input.password : "";

  const fieldErrors: Record<string, string> = {};
  if (!email) fieldErrors.email = "Enter your email address.";
  if (!password) fieldErrors.password = "Enter your password.";
  if (Object.keys(fieldErrors).length > 0) return { ok: false, code: "invalid_input", fieldErrors };

  try {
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
    const next = safeReturnPath(input.next, "/dashboard");
    return { ok: true, redirectTo: isAdmin ? "/admin" : next };
  } catch (err) {
    console.error("Sign-in error:", err instanceof Error ? err.message : err);
    return { ok: false, code: "server_error" };
  }
}
