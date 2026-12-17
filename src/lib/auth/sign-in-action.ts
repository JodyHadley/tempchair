"use server";

import type { AuthFailure, SignInSuccess } from "@/lib/auth/contract";

/**
 * PLACEHOLDER for the sign-in server action on phase1/backend-hardening.
 * The real action sets the session and returns `{ ok: true, redirectTo }`.
 * This stub does not authenticate.
 */
export type SignInActionResult = SignInSuccess | AuthFailure;

export type SignInActionInput = {
  email: string;
  password: string;
};

export async function signInWithPassword(
  input: SignInActionInput,
): Promise<SignInActionResult> {
  void input;
  return { ok: true, redirectTo: "/dashboard" };
}
