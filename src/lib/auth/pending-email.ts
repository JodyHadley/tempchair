import "server-only";

import { cookies } from "next/headers";
import { SIGNUP_EMAIL_COOKIE, SIGNUP_EMAIL_COOKIE_MAX_AGE } from "@/lib/auth/contract";

/** Short-lived httpOnly cookie holding the email awaiting confirmation. Never put in a URL. */

export async function setPendingEmail(email: string): Promise<void> {
  const store = await cookies();
  store.set(SIGNUP_EMAIL_COOKIE, email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SIGNUP_EMAIL_COOKIE_MAX_AGE,
  });
}

export async function getPendingEmail(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(SIGNUP_EMAIL_COOKIE)?.value?.trim().toLowerCase();
  return value || null;
}

export async function clearPendingEmail(): Promise<void> {
  const store = await cookies();
  store.delete(SIGNUP_EMAIL_COOKIE);
}
