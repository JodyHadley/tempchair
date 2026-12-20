import type { ClientSession } from "@/lib/auth/client-session";

export interface AuthUser {
  id: string;
  role: "worker" | "clinic" | "admin";
  email: string;
  name: string;
  initials: string;
  authUserId: string;
}

export function initialsFromDisplayName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

/**
 * Map the server-resolved session to the client AuthUser. Role, profile id and admin
 * status come from the server, never from user-editable user_metadata.
 * Admin sessions have no worker/clinic profileId and must still count as signed in.
 */
export function authUserFromSession(
  supaUser: { id: string; email?: string | null },
  session: ClientSession,
): AuthUser | null {
  if (!session.signedIn) return null;

  if (session.isAdmin || session.role === "admin") {
    const email = supaUser.email ?? "";
    const name = session.name ?? email;
    return {
      id: supaUser.id,
      role: "admin",
      email,
      name,
      initials: session.initials || initialsFromDisplayName(name || email),
      authUserId: supaUser.id,
    };
  }

  if ((session.role !== "worker" && session.role !== "clinic") || !session.profileId) {
    return null;
  }

  const email = supaUser.email ?? "";
  const name = session.name ?? email;
  return {
    id: session.profileId,
    role: session.role,
    email,
    name,
    initials: session.initials || initialsFromDisplayName(name || email),
    authUserId: supaUser.id,
  };
}

export function isSignedInAuthUser(user: AuthUser | null | undefined): user is AuthUser {
  return Boolean(user);
}

/** Top header shows Sign In only when auth has resolved and there is no signed-in user. */
export function headerShowsSignInButton(user: AuthUser | null, isLoading: boolean): boolean {
  return !isLoading && !isSignedInAuthUser(user);
}

export function dashboardHrefForRole(role: AuthUser["role"] | null | undefined): string {
  return role === "admin" ? "/admin" : "/dashboard";
}
