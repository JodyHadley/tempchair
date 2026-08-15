"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  MessageSquare,
  ShieldAlert,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NextActionItem = {
  id: string;
  priority: "primary" | "secondary";
  title: string;
  description: string;
  icon: LucideIcon;
  /** Tab id for dashboard navigation */
  tab?: string;
  href?: string;
  ctaLabel: string;
};

export function NextActionsPanel({
  title = "What to do next",
  items,
  onTabChange,
}: {
  title?: string;
  items: NextActionItem[];
  onTabChange?: (tab: string) => void;
}) {
  if (items.length === 0) {
    return (
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex items-start gap-3 p-4 sm:p-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15">
            <CheckCircle2 className="h-5 w-5 text-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold">You&apos;re all caught up</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              No urgent actions right now. Check back when you have new applications or shifts.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const primary = items.find((i) => i.priority === "primary") ?? items[0];
  const rest = items.filter((i) => i.id !== primary.id).slice(0, 3);
  const PrimaryIcon = primary.icon;

  function runAction(item: NextActionItem) {
    if (item.tab && onTabChange) onTabChange(item.tab);
  }

  return (
    <Card className="border-primary/25 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Primary next action */}
        <div className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <PrimaryIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">{primary.title}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{primary.description}</p>
            </div>
          </div>
          {primary.href ? (
            <Link
              href={primary.href}
              className={cn(buttonVariants(), "w-full shrink-0 sm:w-auto")}
            >
              {primary.ctaLabel}
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          ) : (
            <Button
              className="w-full shrink-0 sm:w-auto"
              onClick={() => runAction(primary)}
            >
              {primary.ctaLabel}
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Secondary actions */}
        {rest.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {rest.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id} className="flex items-center gap-3 p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  {item.href ? (
                    <Link
                      href={item.href}
                      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0")}
                    >
                      {item.ctaLabel}
                    </Link>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => runAction(item)}
                    >
                      {item.ctaLabel}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Build worker next-action list from dashboard state. */
export function buildWorkerNextActions(input: {
  profileComplete: boolean;
  credentialsCount: number;
  applicationsCount: number;
  pendingApps: number;
  upcomingShifts: { job: { title: string; dates: string; clinic: { name: string } } }[];
  unreadMessages: number;
  expiringCredentials: number;
  completedNeedingReview: number;
}): NextActionItem[] {
  const items: NextActionItem[] = [];

  if (input.upcomingShifts.length > 0) {
    const next = input.upcomingShifts[0];
    items.push({
      id: "next-shift",
      priority: "primary",
      title: `Next shift: ${next.job.title}`,
      description: `${next.job.clinic.name} · ${next.job.dates}`,
      icon: CalendarDays,
      tab: "shifts",
      ctaLabel: "View shifts",
    });
  }

  if (input.unreadMessages > 0) {
    items.push({
      id: "unread",
      priority: items.length === 0 ? "primary" : "secondary",
      title: `${input.unreadMessages} unread message${input.unreadMessages !== 1 ? "s" : ""}`,
      description: "A clinic is waiting for your reply.",
      icon: MessageSquare,
      tab: "messages",
      ctaLabel: "Open messages",
    });
  }

  if (input.pendingApps > 0) {
    items.push({
      id: "pending-apps",
      priority: items.length === 0 ? "primary" : "secondary",
      title: `${input.pendingApps} application${input.pendingApps !== 1 ? "s" : ""} awaiting reply`,
      description: "Clinics haven't responded yet — hang tight or browse more jobs.",
      icon: Briefcase,
      tab: "applications",
      ctaLabel: "View applications",
    });
  }

  if (input.expiringCredentials > 0) {
    items.push({
      id: "expiring-creds",
      priority: items.length === 0 ? "primary" : "secondary",
      title: `${input.expiringCredentials} credential${input.expiringCredentials !== 1 ? "s" : ""} expiring soon`,
      description: "Update or renew before your next shift.",
      icon: ShieldAlert,
      tab: "credentials",
      ctaLabel: "Review credentials",
    });
  }

  if (input.completedNeedingReview > 0) {
    items.push({
      id: "reviews",
      priority: items.length === 0 ? "primary" : "secondary",
      title: "Leave a review after your shift",
      description: "Help other professionals with honest feedback.",
      icon: CheckCircle2,
      tab: "shifts",
      ctaLabel: "Review shifts",
    });
  }

  if (!input.profileComplete) {
    items.push({
      id: "profile",
      priority: items.length === 0 ? "primary" : "secondary",
      title: "Complete your profile",
      description: "Bio, rate, location, and experience help clinics choose you.",
      icon: Users,
      tab: "overview",
      ctaLabel: "Edit profile",
    });
  }

  if (input.credentialsCount === 0) {
    items.push({
      id: "add-cred",
      priority: items.length === 0 ? "primary" : "secondary",
      title: "Add a credential",
      description: "Licenses and certs build trust with clinics.",
      icon: ShieldAlert,
      tab: "credentials",
      ctaLabel: "Add credential",
    });
  }

  if (input.applicationsCount === 0 && input.upcomingShifts.length === 0) {
    items.push({
      id: "browse",
      priority: items.length === 0 ? "primary" : "secondary",
      title: "Browse open positions",
      description: "Find temp shifts at clinics near you.",
      icon: Briefcase,
      href: "/jobs",
      ctaLabel: "Browse jobs",
    });
  }

  // Ensure exactly one primary (first item)
  return items.map((item, i) => ({
    ...item,
    priority: i === 0 ? "primary" : "secondary",
  }));
}

/** Build clinic next-action list from dashboard state. */
export function buildClinicNextActions(input: {
  profileComplete: boolean;
  jobsCount: number;
  openJobs: number;
  pendingApps: number;
  unreadMessages: number;
  trialDaysLeft: number | null;
  isPremium: boolean;
  soonestOpenJob: { title: string; dates: string } | null;
}): NextActionItem[] {
  const items: NextActionItem[] = [];

  if (input.pendingApps > 0) {
    items.push({
      id: "pending-apps",
      priority: "primary",
      title: `${input.pendingApps} applicant${input.pendingApps !== 1 ? "s" : ""} waiting`,
      description: "Accept or decline so professionals know where they stand.",
      icon: Users,
      tab: "applications",
      ctaLabel: "Review applicants",
    });
  }

  if (input.unreadMessages > 0) {
    items.push({
      id: "unread",
      priority: items.length === 0 ? "primary" : "secondary",
      title: `${input.unreadMessages} unread message${input.unreadMessages !== 1 ? "s" : ""}`,
      description: "Professionals are waiting for your reply.",
      icon: MessageSquare,
      tab: "messages",
      ctaLabel: "Open messages",
    });
  }

  if (input.soonestOpenJob) {
    items.push({
      id: "open-job",
      priority: items.length === 0 ? "primary" : "secondary",
      title: `Open: ${input.soonestOpenJob.title}`,
      description: `${input.soonestOpenJob.dates} · mark filled when booked`,
      icon: Briefcase,
      tab: "positions",
      ctaLabel: "View positions",
    });
  } else if (input.jobsCount === 0) {
    items.push({
      id: "post",
      priority: items.length === 0 ? "primary" : "secondary",
      title: "Post your first position",
      description: "List a shift to start getting applicants.",
      icon: Briefcase,
      tab: "positions",
      ctaLabel: "Post a position",
    });
  }

  if (!input.profileComplete) {
    items.push({
      id: "profile",
      priority: items.length === 0 ? "primary" : "secondary",
      title: "Complete your clinic profile",
      description: "Phone, address, and description help applicants trust you.",
      icon: CheckCircle2,
      tab: "overview",
      ctaLabel: "Edit profile",
    });
  }

  if (
    !input.isPremium &&
    input.trialDaysLeft !== null &&
    input.trialDaysLeft > 0 &&
    input.trialDaysLeft <= 14
  ) {
    items.push({
      id: "trial",
      priority: items.length === 0 ? "primary" : "secondary",
      title: `Premium trial ends in ${input.trialDaysLeft} day${input.trialDaysLeft !== 1 ? "s" : ""}`,
      description: "Upgrade to keep unlimited postings and market insights.",
      icon: CalendarDays,
      tab: "billing",
      ctaLabel: "View billing",
    });
  }

  return items.map((item, i) => ({
    ...item,
    priority: i === 0 ? "primary" : "secondary",
  }));
}
