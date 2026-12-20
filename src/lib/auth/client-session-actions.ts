"use server";

import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { initialsFromDisplayName } from "@/lib/auth/auth-user";
import type { ClientSession } from "@/lib/auth/client-session";

export type { ClientSession };

/**
 * Session for client UI, resolved on the server from the verified auth user and the
 * Prisma profile keyed by authUserId. The client must not derive role, profileId or
 * admin status from user_metadata, which users can edit.
 */
export async function getClientSession(): Promise<ClientSession> {
  const session = await getSessionUser();
  if (!session) {
    return { signedIn: false, role: null, profileId: null, isAdmin: false, name: null, initials: null };
  }
  let initials: string | null = null;
  if (session.profileId && session.role === "worker") {
    initials = (await prisma.workerProfile.findUnique({ where: { id: session.profileId }, select: { initials: true } }))?.initials ?? null;
  } else if (session.profileId && session.role === "clinic") {
    initials = (await prisma.clinicProfile.findUnique({ where: { id: session.profileId }, select: { initials: true } }))?.initials ?? null;
  } else if (session.isAdmin) {
    initials = initialsFromDisplayName(session.name ?? session.email);
  }
  return {
    signedIn: true,
    role: session.role,
    profileId: session.profileId,
    isAdmin: session.isAdmin,
    name: session.name,
    initials,
  };
}
