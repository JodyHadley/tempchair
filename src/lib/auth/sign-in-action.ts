"use server";

import type { AuthFailure } from "@/lib/auth/contract";

/**
 * PLACEHOLDER for the sign-in server action on phase1/backend-hardening.
 * It does not authenticate. `{ ok: true }` means none of the gate codes fired.
 * The sign-in form still calls the browser client afterward so this branch
 * does not drop the current session path. Remove that call when the real
 * action sets the session itself.
 */
export type SignInActionResult = { ok: true } | AuthFailure;

export type SignInActionInput = {
  email: string;
  password: string;
};

export async function signInWithPassword(
  input: SignInActionInput,
): Promise<SignInActionResult> {
  void input;
  return { ok: true };
}
