import { safeReturnPath } from "@/lib/auth/safe-return-path";

export function destinationAfterSignIn(input: {
  role?: string | null;
  redirectTo?: string | null;
  next?: string | null;
}): string {
  if (input.role === "admin" || input.redirectTo === "/admin") return "/admin";
  if (input.redirectTo) return safeReturnPath(input.redirectTo, "/dashboard");
  return safeReturnPath(input.next, "/dashboard");
}

/**
 * Dashboard is a client page that sends signed-out visitors to /sign-in.
 * After a fresh login the client auth state can still be empty, so wait for
 * loading and one session refresh before treating the visitor as signed out.
 */
export function shouldRedirectDashboardToSignIn(input: {
  isLoading: boolean;
  user: unknown;
  needsProfile: boolean;
  sessionRefreshAttempted: boolean;
}): boolean {
  if (input.isLoading || input.user || input.needsProfile) return false;
  return input.sessionRefreshAttempted;
}
