import type { User } from "@supabase/supabase-js";

function parseAdminAllowlist(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * The Supabase auth email must be confirmed (email_confirmed_at set). Fails closed when
 * the confirmation status is missing or not a valid timestamp. Approved by Jody, Dec 16, 2026.
 */
export function hasConfirmedEmail(user: Pick<User, "email_confirmed_at">): boolean {
  const at = user.email_confirmed_at;
  if (typeof at !== "string" || at.trim() === "") return false;
  return !Number.isNaN(Date.parse(at));
}

/**
 * Admin only if the auth email is confirmed AND either app_metadata.isAdmin is true or the
 * email is on the server-side ADMIN_EMAILS allowlist. app_metadata can only be changed with
 * the service role key. user_metadata is deliberately NOT consulted: users can edit it
 * themselves with supabase.auth.updateUser(), so trusting it allowed privilege escalation.
 */
export function isAdminUser(user: User): boolean {
  if (!hasConfirmedEmail(user)) return false;
  if (user.app_metadata?.isAdmin === true) return true;
  const email = (user.email ?? "").trim().toLowerCase();
  if (!email) return false;
  return parseAdminAllowlist().includes(email);
}
