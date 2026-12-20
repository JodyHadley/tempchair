export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WorkersDirectory } from "@/components/jobs/workers-directory";
import { createMetadata } from "@/lib/seo";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryWorkers } from "@/lib/access/directory-queries";
import { workerDirectoryPrompt } from "@/lib/access/directory-access";
import { getFeatureFlags } from "@/lib/feature-flags/store";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags/keys";
import {
  SignedOutDirectoryBanner,
  UnpaidClinicWorkerBanner,
  WorkerLimitedDirectoryBanner,
} from "@/components/access/access-banner";

export const metadata: Metadata = createMetadata({
  title: "Find Dental Professionals",
  description:
    "Browse qualified dental hygienists, assistants, and dentists available for temp work in the Boise area. Post a position and get applicants on TempChair.",
  path: "/workers",
});

export default async function WorkersPage() {
  const viewer = await getDirectoryViewer();
  const workers = await loadDirectoryWorkers(viewer);
  const flags = await getFeatureFlags().catch(() => ({ ...DEFAULT_FEATURE_FLAGS }));
  const prompt = workerDirectoryPrompt(viewer);

  let cta: { href: string; label: string } = {
    href: "/sign-up?role=clinic",
    label: "Hire Professionals",
  };
  if (viewer.role === "clinic" && viewer.clinicHasActiveSubscription) {
    cta = { href: "/dashboard?post=1", label: "Post a Position" };
  } else if (viewer.role === "clinic") {
    cta = { href: "/dashboard?tab=billing", label: "Upgrade to Premium" };
  } else if (viewer.role === "worker" || viewer.isAdmin) {
    cta = { href: viewer.isAdmin ? "/admin" : "/dashboard", label: "Your Dashboard" };
  }

  return (
    <div>
      <div className="border-b border-border bg-neutral">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <h1 className="text-3xl font-medium tracking-[-0.035em]">Find Dental Professionals</h1>
            <p className="mt-1 text-muted-foreground">
              {prompt === "sign-in"
                ? "Professional names are shown below. Sign in to continue."
                : prompt === "subscribe"
                  ? "Professional names are shown below. Upgrade to Premium to view full profiles."
                  : prompt === "worker-limited"
                    ? "Professional names are shown below. You can open your own full profile."
                    : "Browse qualified hygienists, assistants, and dentists available for temp work."}
            </p>
          </div>
          <Link href={cta.href} className={cn(buttonVariants())}>
            {cta.label}
          </Link>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {prompt === "sign-in" ? (
          <SignedOutDirectoryBanner noun="professionals" returnPath="/workers" />
        ) : null}
        {prompt === "subscribe" ? <UnpaidClinicWorkerBanner /> : null}
        {prompt === "worker-limited" ? <WorkerLimitedDirectoryBanner /> : null}

        {workers.length === 0 ? (
          <div className="mt-12 text-center text-muted-foreground">
            <p>No professionals listed yet. Check back soon.</p>
          </div>
        ) : (
          <WorkersDirectory workers={workers} reviewsEnabled={flags.reviews} />
        )}
      </div>
    </div>
  );
}
