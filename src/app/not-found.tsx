import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/layout/logo";
import { Briefcase, Users, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <Logo size="lg" />
      <p className="mt-8 text-sm font-semibold uppercase tracking-wider text-primary">
        404
      </p>
      <h1 className="mt-2 text-3xl font-medium tracking-[-0.035em]">Page not found</h1>
      <p className="mt-3 text-muted-foreground">
        That link may be outdated or the page moved. Here are useful places to continue.
      </p>
      <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
        <Link href="/" className={cn(buttonVariants(), "w-full sm:w-auto")}>
          <Home className="mr-1.5 h-4 w-4" />
          Home
        </Link>
        <Link
          href="/jobs"
          className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-auto")}
        >
          <Briefcase className="mr-1.5 h-4 w-4" />
          Browse jobs
        </Link>
        <Link
          href="/workers"
          className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-auto")}
        >
          <Users className="mr-1.5 h-4 w-4" />
          Find professionals
        </Link>
      </div>
    </div>
  );
}
