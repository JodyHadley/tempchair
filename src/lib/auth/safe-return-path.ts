const ALLOWED_RETURN_PATHS = new Set(["/jobs", "/workers", "/clinics", "/dashboard", "/pricing"]);

/**
 * Only allow same-origin relative paths. Reject protocol-relative URLs,
 * backslashes, and anything that is not a simple path we actually gate.
 */
export function safeReturnPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (trimmed.includes("://") || trimmed.includes("?") || trimmed.includes("#")) {
    const pathOnly = trimmed.split(/[?#]/, 1)[0] ?? "";
    if (ALLOWED_RETURN_PATHS.has(pathOnly) || pathOnly.startsWith("/jobs/") || pathOnly.startsWith("/workers/") || pathOnly.startsWith("/clinics/")) {
      return pathOnly;
    }
    return fallback;
  }
  if (
    ALLOWED_RETURN_PATHS.has(trimmed) ||
    trimmed.startsWith("/jobs/") ||
    trimmed.startsWith("/workers/") ||
    trimmed.startsWith("/clinics/")
  ) {
    return trimmed;
  }
  return fallback;
}

export function signInHref(returnPath: string): string {
  return `/sign-in?next=${encodeURIComponent(safeReturnPath(returnPath, "/jobs"))}`;
}

export function signUpHref(returnPath: string, role?: "worker" | "clinic"): string {
  const params = new URLSearchParams();
  if (role) params.set("role", role);
  params.set("next", safeReturnPath(returnPath, "/jobs"));
  return `/sign-up?${params.toString()}`;
}
