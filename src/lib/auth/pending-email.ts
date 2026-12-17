import "server-only";

import { cookies } from "next/headers";

/** Short-lived httpOnly cookie holding the email awaiting confirmation. Never put in a URL. */
export const PENDING_EMAIL_COOKIE = "tc_pending_email";
const MAX_AGE_SECONDS = 60 * 60; // 1 hour

export async function setPendingEmail(email: string): Promise<void> {
  const store = await cookies();
  store.set(PENDING_EMAIL_COOKIE, email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function getPendingEmail(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(PENDING_EMAIL_COOKIE)?.value?.trim().toLowerCase();
  return value || null;
}

export async function clearPendingEmail(): Promise<void> {
  const store = await cookies();
  store.delete(PENDING_EMAIL_COOKIE);
}
