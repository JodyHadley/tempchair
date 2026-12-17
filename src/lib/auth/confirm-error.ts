import type { ConfirmErrorCode } from "@/lib/auth/contract";

/** Map a failed verifyOtp to the error page code. */
export function confirmErrorCodeFor(error: { code?: string | null } | null | undefined): ConfirmErrorCode {
  return error?.code === "otp_expired" ? "expired" : "invalid";
}
