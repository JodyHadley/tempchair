import type { AuthErrorCode } from "@/lib/auth/contract";

export function signUpErrorMessage(code: AuthErrorCode, retryAfter?: number): string {
  switch (code) {
    case "captcha_failed":
      return "Please complete the verification check and try again.";
    case "rate_limited":
      return `Too many attempts. Please try again in ${retryAfter ?? 60} seconds.`;
    case "invalid_input":
      return "Please check your details. Passwords must be at least 8 characters.";
    default:
      return "Something went wrong. Please try again.";
  }
}

export function signInErrorMessage(code: AuthErrorCode, retryAfter?: number): string {
  switch (code) {
    case "email_not_confirmed":
      return "Please confirm your email before signing in. Check your inbox for the confirmation link.";
    case "rate_limited":
      return `Too many sign-in attempts. Please try again in ${retryAfter ?? 60} seconds.`;
    case "invalid_input":
      return "Please enter your email and password.";
    case "captcha_failed":
      return "Please complete the verification check and try again.";
    case "invalid_credentials":
      return "Invalid email or password.";
    default:
      return "Something went wrong. Please try again.";
  }
}
