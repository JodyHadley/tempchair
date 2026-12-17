import "server-only";

import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isAdminUser } from "@/lib/auth/admin";
import { toSessionUser } from "@/lib/auth/resolve-session";
import { prisma } from "@/lib/db/prisma";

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

export { isAdminUser };
export { toSessionUser, type ProfileLookup } from "@/lib/auth/resolve-session";
import type { ProfileLookup } from "@/lib/auth/resolve-session";

export async function lookupProfiles(authUserId: string): Promise<ProfileLookup> {
  const [worker, clinic] = await Promise.all([
    prisma.workerProfile.findUnique({
      where: { authUserId },
      select: { id: true, firstName: true, lastName: true },
    }),
    prisma.clinicProfile.findUnique({
      where: { authUserId },
      select: { id: true, name: true },
    }),
  ]);
  return { worker, clinic };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  if (isAdminUser(user)) {
    return toSessionUser(user, { worker: null, clinic: null });
  }
  return toSessionUser(user, await lookupProfiles(user.id));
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
