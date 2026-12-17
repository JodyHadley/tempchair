"use server";

import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { getClientIp, limitAll, RULES } from "@/lib/security/rate-limit";
import { isPasswordPwned } from "@/lib/auth/pwned";
import type { AuthFailure } from "@/lib/auth/contract";

export type UpdatePasswordResult = { ok: true } | AuthFailure;

/**
 * Set a new password for the signed-in user, used by the dashboard "Change password" card
 * and by /reset-password after a recovery link. Runs the leaked-password check on the server.
 *
 * Errors: invalid_input (fieldErrors.password), password_pwned, rate_limited, server_error.
 */
export async function updatePassword(input: { password: string }): Promise<UpdatePasswordResult> {
  const password = typeof input?.password === "string" ? input.password : "";
  if (password.length < 8) {
    return { ok: false, code: "invalid_input", fieldErrors: { password: "Use at least 8 characters." } };
  }
  if (password.length > 128) {
    return { ok: false, code: "invalid_input", fieldErrors: { password: "Password must be 128 characters or fewer." } };
  }

  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false, code: "server_error" };

    const ip = await getClientIp();
    const rl = await limitAll([{ rule: RULES.loginIp, value: ip }]);
    if (!rl.allowed) return { ok: false, code: "rate_limited", retryAfter: rl.retryAfter };

    if (await isPasswordPwned(password)) return { ok: false, code: "password_pwned" };

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      console.error("Password update error:", error.message);
      return { ok: false, code: "server_error" };
    }
    return { ok: true };
  } catch (err) {
    console.error("Password update error:", err instanceof Error ? err.message : err);
    return { ok: false, code: "server_error" };
  }
}
