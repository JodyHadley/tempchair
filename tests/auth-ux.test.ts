import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  authUserFromSession,
  dashboardHrefForRole,
  headerShowsSignInButton,
} from "@/lib/auth/auth-user";
import type { ClientSession } from "@/lib/auth/client-session";
import {
  destinationAfterSignIn,
  shouldRedirectDashboardToSignIn,
} from "@/lib/auth/sign-in-redirect";
import {
  clinicProfilePath,
  clinicsPageShouldFetchJobs,
  shouldFetchDirectoryJobs,
  workerProfilePath,
} from "@/lib/access/directory-links";

function session(overrides: Partial<ClientSession> = {}): ClientSession {
  return {
    signedIn: true,
    role: "worker",
    profileId: "worker-1",
    isAdmin: false,
    name: "Sarah Johnson",
    initials: "SJ",
    ...overrides,
  };
}

function readSrc(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), "utf8");
}

test("admin sessions map to a signed-in AuthUser without a worker or clinic profile", () => {
  const admin = authUserFromSession(
    { id: "auth-admin", email: "Jody@Tempchair.com" },
    session({
      role: "admin",
      profileId: null,
      isAdmin: true,
      name: "Jody",
      initials: null,
    }),
  );
  assert.ok(admin);
  assert.equal(admin?.role, "admin");
  assert.equal(admin?.email, "Jody@Tempchair.com");
  assert.equal(admin?.initials, "JO");
  assert.equal(headerShowsSignInButton(admin, false), false);
  assert.equal(dashboardHrefForRole(admin?.role), "/admin");
});

test("header shows Sign In only after auth resolves with no user", () => {
  assert.equal(headerShowsSignInButton(null, true), false);
  assert.equal(headerShowsSignInButton(null, false), true);
  const worker = authUserFromSession({ id: "auth-worker", email: "sarah@example.com" }, session());
  assert.equal(headerShowsSignInButton(worker, false), false);
});

test("signed-in sessions without a profile stay unmapped so profile setup can run", () => {
  assert.equal(
    authUserFromSession(
      { id: "auth-new", email: "new@example.com" },
      session({ role: null, profileId: null, isAdmin: false, name: null, initials: null }),
    ),
    null,
  );
});

test("sign-in refresh lands on the requested destination, including admin", () => {
  assert.equal(destinationAfterSignIn({ redirectTo: "/dashboard" }), "/dashboard");
  assert.equal(destinationAfterSignIn({ next: "/jobs" }), "/jobs");
  assert.equal(destinationAfterSignIn({ redirectTo: "/workers" }), "/workers");
  assert.equal(destinationAfterSignIn({ redirectTo: "/clinics" }), "/clinics");
  assert.equal(destinationAfterSignIn({ role: "admin", redirectTo: "/admin" }), "/admin");
  assert.equal(destinationAfterSignIn({ redirectTo: "/admin" }), "/admin");
});

test("dashboard waits for a session refresh before bouncing back to sign-in", () => {
  assert.equal(
    shouldRedirectDashboardToSignIn({
      isLoading: true,
      user: null,
      needsProfile: false,
      sessionRefreshAttempted: false,
    }),
    false,
  );
  assert.equal(
    shouldRedirectDashboardToSignIn({
      isLoading: false,
      user: null,
      needsProfile: false,
      sessionRefreshAttempted: false,
    }),
    false,
  );
  assert.equal(
    shouldRedirectDashboardToSignIn({
      isLoading: false,
      user: null,
      needsProfile: false,
      sessionRefreshAttempted: true,
    }),
    true,
  );
  assert.equal(
    shouldRedirectDashboardToSignIn({
      isLoading: false,
      user: { role: "clinic" },
      needsProfile: false,
      sessionRefreshAttempted: true,
    }),
    false,
  );
});

test("sign-in page refreshes client auth before navigating", () => {
  const source = readSrc("src/app/(auth)/sign-in/page.tsx");
  assert.match(source, /refreshSession/);
  assert.match(source, /destinationAfterSignIn/);
  const refreshAt = source.indexOf("await refreshSession()");
  const pushAt = source.indexOf("router.push");
  assert.ok(refreshAt >= 0 && pushAt > refreshAt);
});

test("View Profile on /workers links to /workers/[id]", () => {
  assert.equal(workerProfilePath("worker-1"), "/workers/worker-1");
  const source = readSrc("src/components/jobs/workers-directory.tsx");
  assert.match(source, /workerProfilePath\(worker\.id\)/);
  assert.match(source, /View Profile/);
  assert.doesNotMatch(source, /setSelected/);
});

test("signed-in clinic cards link to /clinics/[id]", () => {
  assert.equal(clinicProfilePath("clinic-1"), "/clinics/clinic-1");
  const source = readSrc("src/app/(dashboard)/clinics/page.tsx");
  assert.match(source, /clinicProfilePath\(clinic\.id\)/);
  assert.match(source, /View Clinic/);
});

test("clinics directory does not fetch /api/jobs when signed out or signed in", () => {
  assert.equal(shouldFetchDirectoryJobs({ signedIn: false, needed: true }), false);
  assert.equal(shouldFetchDirectoryJobs({ signedIn: true, needed: true }), true);
  assert.equal(clinicsPageShouldFetchJobs(false), false);
  assert.equal(clinicsPageShouldFetchJobs(true), false);
  const source = readSrc("src/app/(dashboard)/clinics/page.tsx");
  assert.doesNotMatch(source, /fetch\(/);
  assert.doesNotMatch(source, /["'`]\/api\/jobs/);
  assert.match(source, /clinicsPageShouldFetchJobs/);
});

test("top header treats admin users as signed in", () => {
  const source = readSrc("src/components/layout/header.tsx");
  assert.match(source, /headerShowsSignInButton/);
  assert.match(source, /user\.role === "admin"/);
  assert.match(source, /Sign Out/);
});
