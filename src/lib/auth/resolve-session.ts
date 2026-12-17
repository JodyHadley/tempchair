import type { User } from "@supabase/supabase-js";
import { isAdminUser } from "@/lib/auth/admin";
import type { SessionUser } from "@/lib/auth/session";

export type ProfileLookup = {
  worker: { id: string; firstName: string; lastName: string } | null;
  clinic: { id: string; name: string } | null;
};

/**
 * Build the session from the verified Supabase user plus the Prisma profile rows
 * linked by authUserId. user_metadata is never used for role or profileId: users can
 * edit it themselves with supabase.auth.updateUser(). Display name is cosmetic only.
 */
export function toSessionUser(user: User, profiles: ProfileLookup): SessionUser {
  const meta = user.user_metadata ?? {};
  const displayName = typeof meta.name === "string" ? meta.name : null;

  if (isAdminUser(user)) {
    return {
      authUserId: user.id,
      email: user.email ?? "",
      role: "admin",
      profileId: null,
      isAdmin: true,
      name: displayName ?? user.email ?? null,
    };
  }

  if (profiles.worker) {
    const w = profiles.worker;
    return {
      authUserId: user.id,
      email: user.email ?? "",
      role: "worker",
      profileId: w.id,
      isAdmin: false,
      name: `${w.firstName} ${w.lastName}`.trim() || displayName,
    };
  }

  if (profiles.clinic) {
    const c = profiles.clinic;
    return {
      authUserId: user.id,
      email: user.email ?? "",
      role: "clinic",
      profileId: c.id,
      isAdmin: false,
      name: c.name || displayName,
    };
  }

  // Signed in but no profile yet (e.g. new Google user finishing setup).
  return {
    authUserId: user.id,
    email: user.email ?? "",
    role: null,
    profileId: null,
    isAdmin: false,
    name: displayName,
  };
}

