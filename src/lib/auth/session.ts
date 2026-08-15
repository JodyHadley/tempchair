import "server-only";

import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export class AuthError extends Error {
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "AuthError";
  }
}

export type SessionRole = "worker" | "clinic" | "admin";

export type SessionUser = {
  authUserId: string;
  email: string;
  role: SessionRole | null;
  profileId: string | null;
  isAdmin: boolean;
  name: string | null;
};

function parseAdminAllowlist(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Admin if email is on ADMIN_EMAILS allowlist, else fall back to metadata flags. */
export function isAdminUser(user: User): boolean {
  const email = (user.email ?? "").toLowerCase();
  const allowlist = parseAdminAllowlist();
  if (allowlist.length > 0) {
    return allowlist.includes(email);
  }
  return (
    user.app_metadata?.isAdmin === true ||
    user.user_metadata?.isAdmin === true
  );
}

export function toSessionUser(user: User): SessionUser {
  const isAdmin = isAdminUser(user);
  const meta = user.user_metadata ?? {};

  if (isAdmin) {
    return {
      authUserId: user.id,
      email: user.email ?? "",
      role: "admin",
      profileId: typeof meta.profileId === "string" ? meta.profileId : null,
      isAdmin: true,
      name: typeof meta.name === "string" ? meta.name : user.email ?? null,
    };
  }

  const role =
    meta.role === "worker" || meta.role === "clinic" ? meta.role : null;
  const profileId = typeof meta.profileId === "string" ? meta.profileId : null;

  return {
    authUserId: user.id,
    email: user.email ?? "",
    role,
    profileId,
    isAdmin: false,
    name: typeof meta.name === "string" ? meta.name : null,
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return toSessionUser(user);
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getSessionUser();
  if (!session) throw new AuthError("You must be signed in.");
  return session;
}

export async function requireWorker(profileId?: string): Promise<
  SessionUser & { role: "worker"; profileId: string }
> {
  const session = await requireSession();
  if (session.role !== "worker" || !session.profileId) {
    throw new AuthError("Worker account required.");
  }
  if (profileId && session.profileId !== profileId) {
    throw new AuthError("You can only access your own worker profile.");
  }
  return session as SessionUser & { role: "worker"; profileId: string };
}

export async function requireClinic(profileId?: string): Promise<
  SessionUser & { role: "clinic"; profileId: string }
> {
  const session = await requireSession();
  if (session.role !== "clinic" || !session.profileId) {
    throw new AuthError("Clinic account required.");
  }
  if (profileId && session.profileId !== profileId) {
    throw new AuthError("You can only access your own clinic profile.");
  }
  return session as SessionUser & { role: "clinic"; profileId: string };
}

export async function requireAdmin(): Promise<SessionUser> {
  const session = await requireSession();
  if (!session.isAdmin) {
    throw new AuthError("Admin access required.");
  }
  return session;
}

/** Map AuthError to a standard action error result. */
export function authFailure(err: unknown): { success: false; error: string } {
  if (err instanceof AuthError) {
    return { success: false, error: err.message };
  }
  console.error("Unexpected auth error:", err);
  return { success: false, error: "Unauthorized." };
}

export function isAuthError(err: unknown): err is AuthError {
  return err instanceof AuthError;
}
