export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getAllWorkers } from "@/lib/db/queries";
import { WorkersDirectory } from "@/components/jobs/workers-directory";
import { createMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = createMetadata({
  title: "Find Dental Professionals",
  description:
    "Browse qualified dental hygienists, assistants, and dentists available for temp work in the Boise area. Post a position and get applicants on TempChair.",
  path: "/workers",
});

export default async function WorkersPage() {
  const workers = await getAllWorkers();

  let cta: { href: string; label: string } = {
    href: "/sign-up?role=worker",
    label: "List Your Profile",
  };
  try {
    // Role comes from the server session (Prisma row keyed by authUserId), not user_metadata.
    const session = await getSessionUser();
    if (session?.role === "clinic") {
      cta = { href: "/dashboard?post=1", label: "Post a Position" };
    } else if (session?.role === "worker" || session?.isAdmin) {
      cta = { href: "/dashboard", label: "Your Dashboard" };
    } else if (!session) {
      cta = { href: "/sign-up?role=clinic", label: "Hire Professionals" };
    }
  } catch {
    /* guest */
  }

  const workersData = workers.map((worker) => ({
    id: worker.id,
    firstName: worker.firstName,
    lastName: worker.lastName,
    initials: worker.initials,
    specialty: worker.specialty,
    location: worker.location,
    bio: worker.bio,
    experience: worker.experience,
    rating: worker.rating,
    reviewCount: worker.reviewCount,
    certifications: worker.certifications,
    availability: worker.availability,
    hourlyRate: worker.hourlyRate,
  }));

  return (
    <div>
      <div className="border-b border-border bg-neutral">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <h1 className="text-3xl font-medium tracking-[-0.035em]">Find Dental Professionals</h1>
            <p className="mt-1 text-muted-foreground">
              Browse qualified hygienists, assistants, and dentists available for temp work.
            </p>
          </div>
          <Link href={cta.href} className={cn(buttonVariants())}>
            {cta.label}
          </Link>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

      {workersData.length === 0 ? (
        <div className="mt-12 text-center text-muted-foreground">
          <p>No professionals listed yet. Check back soon.</p>
        </div>
      ) : (
        <WorkersDirectory workers={workersData} />
      )}
      </div>
    </div>
  );
}
