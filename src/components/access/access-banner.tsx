import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { signInHref, signUpHref } from "@/lib/auth/safe-return-path";

export function AccessBanner({
  eyebrow,
  title,
  description,
  primaryHref,
  primaryLabel,
  secondaryHref,
  secondaryLabel,
}: {
  eyebrow: string;
  title: string;
  description: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}) {
  return (
    <div className="mb-8 rounded-lg border border-gold/35 bg-[linear-gradient(135deg,#0D1C26_0%,#0E1A24_100%)] p-6 text-white sm:p-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold">{eyebrow}</p>
      <h2 className="mt-2 text-2xl font-medium tracking-[-0.035em]">{title}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-white/75">{description}</p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Link href={primaryHref} className={cn(buttonVariants({ variant: "gold" }))}>
          {primaryLabel}
        </Link>
        {secondaryHref && secondaryLabel ? (
          <Link
            href={secondaryHref}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white",
            )}
          >
            {secondaryLabel}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export function SignedOutDirectoryBanner({
  noun,
  returnPath,
}: {
  noun: "clinics" | "professionals";
  returnPath: string;
}) {
  return (
    <AccessBanner
      eyebrow="Sign in to see more"
      title={`You're viewing ${noun === "clinics" ? "clinic" : "professional"} names only`}
      description={
        noun === "clinics"
          ? "Sign in or create an account to view full clinic information, including location, contact details, and practice descriptions."
          : "Sign in or create an account to continue. Full professional profiles are available to clinics with an active Premium subscription."
      }
      primaryHref={signInHref(returnPath)}
      primaryLabel="Sign in"
      secondaryHref={signUpHref(returnPath)}
      secondaryLabel="Create an account"
    />
  );
}

export function UnpaidClinicWorkerBanner() {
  return (
    <AccessBanner
      eyebrow="Premium required"
      title="Subscribe to view full professional profiles"
      description="Your clinic can see professional names. Upgrade to Premium to view bios, licenses, availability, rates, and contact details."
      primaryHref="/dashboard?tab=billing"
      primaryLabel="Upgrade to Premium"
      secondaryHref="/pricing"
      secondaryLabel="View pricing"
    />
  );
}

export function WorkerLimitedDirectoryBanner() {
  return (
    <AccessBanner
      eyebrow="Directory preview"
      title="Professional names only"
      description="Full profiles of other professionals are available to clinics with an active Premium subscription. You can still open your own profile."
      primaryHref="/dashboard"
      primaryLabel="Go to dashboard"
    />
  );
}
