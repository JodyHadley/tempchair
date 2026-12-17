import type { User } from "@supabase/supabase-js";

function parseAdminAllowlist(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Admin only if the (confirmed) email is on the server-side ADMIN_EMAILS allowlist,
 * or app_metadata.isAdmin is true. app_metadata can only be changed with the service
 * role key. user_metadata is deliberately NOT consulted: users can edit it themselves
 * with supabase.auth.updateUser(), so trusting it allowed privilege escalation.
 */
export function isAdminUser(user: User): boolean {
  if (user.app_metadata?.isAdmin === true) return true;
  const email = (user.email ?? "").trim().toLowerCase();
  if (!email) return false;
  // Only trust the email for admin if Supabase has confirmed it.
  if (!user.email_confirmed_at) return false;
  return parseAdminAllowlist().includes(email);
}
