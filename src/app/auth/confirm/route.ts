import { type NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { clearPendingEmail } from "@/lib/auth/pending-email";
import type { ConfirmErrorCode } from "@/lib/auth/contract";
import { confirmErrorCodeFor } from "@/lib/auth/confirm-error";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES: EmailOtpType[] = ["email", "signup"];

/**
 * GET /auth/confirm?token_hash=...&type=email
 *
 * Target of the Supabase "Confirm signup" email. The template must link to:
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const fail = (code: ConfirmErrorCode) =>
    NextResponse.redirect(new URL("/auth/confirm/error?code=" + code, origin));

  if (!tokenHash || !type || !ALLOWED_TYPES.includes(type)) {
    return fail("missing");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (!error) {
    await clearPendingEmail().catch(() => {});
    // The account is confirmed; require a normal sign-in.
    await supabase.auth.signOut().catch(() => {});
    return NextResponse.redirect(new URL("/sign-in?verified=1", origin));
  }
  console.error("Email confirmation failed:", error.code ?? error.message);
  return fail(confirmErrorCodeFor(error));
}
