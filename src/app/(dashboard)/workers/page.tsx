export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getAllWorkers } from "@/lib/db/queries";
import { WorkersDirectory } from "@/components/jobs/workers-directory";
import { createMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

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
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.user_metadata?.role === "clinic") {
      cta = { href: "/dashboard?post=1", label: "Post a Position" };
    } else if (user?.user_metadata?.role === "worker") {
      cta = { href: "/dashboard", label: "Your Dashboard" };
    } else if (!user) {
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
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Find Dental Professionals</h1>
          <p className="mt-1 text-muted-foreground">
            Browse qualified hygienists, assistants, and dentists available for temp work.
          </p>
        </div>
        <Link href={cta.href} className={cn(buttonVariants())}>
          {cta.label}
        </Link>
      </div>

      {workersData.length === 0 ? (
        <div className="mt-12 text-center text-muted-foreground">
          <p>No professionals listed yet. Check back soon.</p>
        </div>
      ) : (
        <WorkersDirectory workers={workersData} />
      )}
    </div>
  );
}
