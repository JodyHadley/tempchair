"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ClinicProfileEdit } from "./clinic-profile-edit";
import { ReviewForm, PrivateBadge } from "./review-form";
import { ReviewEditForm } from "./review-edit-form";
import { PostPositionForm } from "./post-position-form";
import { EditPositionForm } from "./edit-position-form";
import { MessageThread } from "./message-thread";
import { BillingTab } from "./billing-tab";
import { ChangePassword } from "./change-password";
import { ClinicEmailPreferences } from "./clinic-email-preferences";
import { ApplicationRespondButtons } from "./application-respond-buttons";
import { EmptyState } from "./empty-state";
import { OnboardingChecklist } from "./onboarding-checklist";
import { MessagesInbox } from "./messages-inbox";
import { JobStatusActions } from "./job-status-actions";
import {
  NextActionsPanel,
  buildClinicNextActions,
} from "./next-actions";
import { DashboardTabsScroll } from "./dashboard-tabs-scroll";
import {
  DashboardMobileNav,
  clinicMobileMoreItems,
  clinicMobileNavItems,
} from "./dashboard-mobile-nav";
import { LifecycleStrip } from "./lifecycle-strip";
import { CredentialTrustSummary } from "./credential-trust";
import { toast } from "sonner";
import { safeExternalHref } from "@/lib/safe-url";
import { formatRelativePostedTime } from "@/lib/jobs/posted-time";
import { isExpiredOpenJob, isPublicOpenJob } from "@/lib/jobs/expiration";
import {
  Star,
  MapPin,
  CalendarDays,
  Clock,
  Briefcase,
  Users,
  Phone,
  Globe,
  Pencil,
  MessageSquarePlus,
  Plus,
  DollarSign,
  Crown,
} from "lucide-react";
import type { getClinicDashboardData } from "@/lib/db/actions";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags/keys";

type DashboardData = Awaited<ReturnType<typeof getClinicDashboardData>>;

type StatusKey = "pending" | "accepted" | "rejected" | "withdrawn";
type JobStatusKey = "open" | "filled" | "completed" | "cancelled";

const jobStatusConfig: Record<JobStatusKey, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  open: { label: "Open", variant: "default" },
  filled: { label: "Filled", variant: "secondary" },
  completed: { label: "Completed", variant: "outline" },
  cancelled: { label: "Cancelled", variant: "destructive" },
};

const appStatusConfig: Record<StatusKey, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Pending", variant: "outline" },
  accepted: { label: "Accepted", variant: "default" },
  rejected: { label: "Declined", variant: "destructive" },
  withdrawn: { label: "Withdrawn", variant: "secondary" },
};

export function ClinicDashboard({ data, onRefresh }: { data: DashboardData; onRefresh?: () => void }) {
  const { clinic, jobs, reviews, reviewsGiven, marketRates, marketName, isPremium, trialDaysLeft } = data;
  const emailSuppressed = data.emailSuppressed ?? false;
  const flags = data.featureFlags ?? DEFAULT_FEATURE_FLAGS;
  const searchParams = useSearchParams();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [reviewingApp, setReviewingApp] = useState<string | null>(null);
  const [editingReview, setEditingReview] = useState<string | null>(null);
  const [editingJob, setEditingJob] = useState<string | null>(null);
  const [reviewView, setReviewView] = useState<"received" | "given">("received");
  const postRequested = searchParams.get("post") === "1";
  const tabParam = searchParams.get("tab");
  const payment = searchParams.get("payment");
  const urlTab = postRequested
    ? "positions"
    : (tabParam === "messages" && flags.messages) ||
        tabParam === "applications" ||
        tabParam === "positions" ||
        (tabParam === "reviews" && flags.reviews) ||
        tabParam === "billing" ||
        tabParam === "settings"
      ? tabParam
      : payment === "premium_success"
        ? "billing"
        : null;
  const [activeTab, setActiveTab] = useState(urlTab ?? "overview");
  const [showPostForm, setShowPostForm] = useState(postRequested);
  const [urlSnapshot, setUrlSnapshot] = useState({
    postRequested,
    urlTab,
    payment,
  });

  if (
    urlSnapshot.postRequested !== postRequested ||
    urlSnapshot.urlTab !== urlTab ||
    urlSnapshot.payment !== payment
  ) {
    setUrlSnapshot({ postRequested, urlTab, payment });
    if (urlTab) setActiveTab(urlTab);
    if (postRequested) setShowPostForm(true);
  }

  useEffect(() => {
    if (payment === "success") {
      toast.success("Payment successful", {
        description: "You can post your position now.",
      });
      router.replace("/dashboard?post=1", { scroll: false });
      return;
    }
    if (payment === "premium_success") {
      toast.success("Welcome to Premium", {
        description: "Unlimited postings and market insights are unlocked.",
      });
      router.replace("/dashboard?tab=billing", { scroll: false });
      return;
    }
    if (payment === "cancelled") {
      toast.message("Checkout cancelled", {
        description: "No charge was made.",
      });
      router.replace("/dashboard", { scroll: false });
      return;
    }
    if (postRequested) {
      router.replace("/dashboard", { scroll: false });
    }
  }, [payment, postRequested, router]);

  if (!clinic) return null;

  const allApplications = jobs.flatMap((job) =>
    job.applications.map((app) => ({ ...app, job })),
  );

  const messageThreads = allApplications
    .filter((a) => a.status === "pending" || a.status === "accepted")
    .map((app) => {
      const msgs = app.messages ?? [];
      const unread = msgs.filter(
        (m: { senderRole: string; readAt: Date | null }) =>
          m.senderRole === "worker" && !m.readAt,
      ).length;
      const last = [...msgs].sort(
        (a: { createdAt: Date }, b: { createdAt: Date }) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )[0];
      return {
        applicationId: app.id,
        jobTitle: app.job.title,
        jobDates: app.job.dates,
        otherName: `${app.worker.firstName} ${app.worker.lastName}`,
        otherInitials: app.worker.initials,
        applicationStatus: app.status,
        lastMessage: last
          ? {
              content: last.content,
              senderRole: last.senderRole,
              senderName: last.senderName,
              createdAt: last.createdAt,
            }
          : null,
        unreadCount: unread,
        messageCount: msgs.length,
      };
    })
    .sort((a, b) => {
      if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
      if (b.unreadCount > 0 && a.unreadCount === 0) return 1;
      const aTime = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
      const bTime = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
      return bTime - aTime;
    });

  const totalUnreadMessages = messageThreads.reduce((sum, t) => sum + t.unreadCount, 0);
  const openApplicationId = searchParams.get("application");

  const openJobs = jobs.filter((j) => isPublicOpenJob(j)).length;
  const pendingApps = allApplications.filter((a) => a.status === "pending").length;
  const acceptedWorkers = allApplications.filter((a) => a.status === "accepted").length;
  const profileComplete =
    Boolean(clinic.phone?.trim()) &&
    Boolean(clinic.address?.trim()) &&
    Boolean(clinic.description?.trim()) &&
    clinic.description.length > 20;

  const openJobsList = jobs
    .filter((j) => isPublicOpenJob(j))
    .sort(
      (a, b) =>
        new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
    );
  const soonestOpenJob = openJobsList[0]
    ? { title: openJobsList[0].title, dates: openJobsList[0].dates }
    : null;

  const nextActions = buildClinicNextActions({
    profileComplete,
    jobsCount: jobs.length,
    openJobs,
    pendingApps,
    unreadMessages: flags.messages ? totalUnreadMessages : 0,
    trialDaysLeft: trialDaysLeft ?? null,
    isPremium: Boolean(isPremium),
    soonestOpenJob,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-medium tracking-[-0.035em]">{clinic.name}</h1>
        <p className="mt-1 text-muted-foreground">Your positions, applicants, and schedule in one place.</p>
      </div>

      <OnboardingChecklist
        profileId={clinic.id}
        role="clinic"
        onTabChange={setActiveTab}
        steps={[
          {
            id: "profile",
            label: "Complete your clinic profile",
            done: profileComplete,
            action: { type: "tab", value: "overview" },
            actionLabel: "Edit profile",
          },
          {
            id: "post",
            label: "Post your first position",
            done: jobs.length > 0,
            action: { type: "tab", value: "positions" },
            actionLabel: "Post position",
          },
          {
            id: "respond",
            label: "Respond to an applicant",
            done: allApplications.some((a) => a.status === "accepted" || a.status === "rejected"),
            action: { type: "tab", value: "applications" },
            actionLabel: "View applicants",
          },
        ]}
      />

      <Tabs value={activeTab} onValueChange={(v) => v && setActiveTab(v)}>
        <div className="mb-6 hidden md:block">
          <DashboardTabsScroll className="mb-0">
            <TabsList variant="line" className="mb-0 w-max min-w-full justify-start">
              <TabsTrigger value="overview" className="px-3">Overview</TabsTrigger>
              <TabsTrigger value="positions" className="px-3">Positions ({jobs.length})</TabsTrigger>
              <TabsTrigger value="applications" className="px-3">
                Applicants ({allApplications.length})
                {pendingApps > 0 && (
                  <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                    {pendingApps}
                  </span>
                )}
              </TabsTrigger>
              {flags.messages ? (
                <TabsTrigger value="messages" className="px-3">
                  Messages
                  {totalUnreadMessages > 0 && (
                    <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                      {totalUnreadMessages}
                    </span>
                  )}
                </TabsTrigger>
              ) : null}
              {flags.reviews ? (
                <TabsTrigger value="reviews" className="px-3">
                  Reviews ({reviews.length + reviewsGiven.length})
                </TabsTrigger>
              ) : null}
              <TabsTrigger value="billing" className="px-3">Billing</TabsTrigger>
              <TabsTrigger value="settings" className="px-3">Settings</TabsTrigger>
            </TabsList>
          </DashboardTabsScroll>
        </div>

        {/* Overview Tab */}
        <TabsContent value="overview">
          <div className="mb-6">
            <NextActionsPanel items={nextActions} onTabChange={setActiveTab} />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            {editing ? (
              <div className="lg:col-span-1">
                <ClinicProfileEdit
                  clinic={clinic}
                  onClose={() => setEditing(false)}
                  onSaved={() => {
                    setEditing(false);
                    onRefresh?.();
                  }}
                />
              </div>
            ) : (
            <Card className="lg:col-span-1">
              <CardContent className="p-6">
                <div className="flex flex-col items-center text-center">
                  <Avatar className="h-20 w-20">
                    {clinic.logoUrl ? (
                      <AvatarImage src={clinic.logoUrl} alt={`${clinic.name} logo`} className="object-contain p-1" />
                    ) : null}
                    <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">{clinic.initials}</AvatarFallback>
                  </Avatar>
                  <h2 className="mt-4 text-lg font-semibold">{clinic.name}</h2>
                  {clinic.premiumTier ? (
                    <Badge variant="default" className="mt-1.5 text-xs">
                      <Crown className="mr-0.5 h-3 w-3" />
                      Premium Plan
                    </Badge>
                  ) : trialDaysLeft && trialDaysLeft > 0 ? (
                    <Badge variant="default" className="mt-1.5 text-xs">
                      <Crown className="mr-0.5 h-3 w-3" />
                      Premium Trial — {trialDaysLeft} day{trialDaysLeft !== 1 ? "s" : ""} left
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="mt-1.5 text-xs">
                      Standard Plan
                    </Badge>
                  )}
                  <p className="mt-1.5 text-sm text-muted-foreground">{clinic.contactName}</p>
                  <div className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />{clinic.location}
                  </div>
                  {flags.reviews ? (
                    <div className="mt-1 flex items-center gap-1 text-sm">
                      <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                      <span className="font-medium">{clinic.rating}</span>
                      <span className="text-muted-foreground">({clinic.reviewCount} reviews)</span>
                    </div>
                  ) : null}
                  <Separator className="my-4" />
                  <div className="w-full text-left space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Address</p>
                    <p className="text-sm">{clinic.address}</p>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mt-3">Phone</p>
                    <p className="text-sm flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{clinic.phone}</p>
                    {safeExternalHref(clinic.website) ? (
                      <>
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mt-3">Website</p>
                        <a
                          href={safeExternalHref(clinic.website) ?? undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm flex items-center gap-1 text-primary hover:underline break-all"
                        >
                          <Globe className="h-3.5 w-3.5 shrink-0" />
                          {clinic.website?.replace(/^https?:\/\//, "")}
                        </a>
                      </>
                    ) : null}
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mt-3">About</p>
                    <p className="text-sm text-muted-foreground">{clinic.description}</p>
                  </div>
                  <Button
                    variant="outline"
                    className="mt-4 w-full"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil className="h-3.5 w-3.5 mr-1.5" />
                    Edit Profile
                  </Button>
                </div>
              </CardContent>
            </Card>
            )}

            <div className="lg:col-span-2 space-y-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <HelpTooltip text="The number of job postings you currently have that are accepting applications. Click to view your positions.">
                  <Card className="cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all" onClick={() => setActiveTab("positions")}>
                    <CardContent className="p-4 text-center">
                      <p className="text-2xl font-bold text-primary">{openJobs}</p>
                      <p className="text-xs text-muted-foreground">Open Positions</p>
                    </CardContent>
                  </Card>
                </HelpTooltip>
                <HelpTooltip text="Applicants waiting for your response. Click to accept or decline them.">
                  <Card className="cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all" onClick={() => setActiveTab("applications")}>
                    <CardContent className="p-4 text-center">
                      <p className="text-2xl font-bold text-primary">{pendingApps}</p>
                      <p className="text-xs text-muted-foreground">Waiting on you</p>
                    </CardContent>
                  </Card>
                </HelpTooltip>
                <HelpTooltip text="Dental professionals you've accepted and confirmed for shifts.">
                  <Card className="cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all" onClick={() => setActiveTab("applications")}>
                    <CardContent className="p-4 text-center">
                      <p className="text-2xl font-bold text-primary">{acceptedWorkers}</p>
                      <p className="text-xs text-muted-foreground">Professionals booked</p>
                    </CardContent>
                  </Card>
                </HelpTooltip>
                <HelpTooltip text="Your average rating from dental professionals who have worked at your clinic. Higher ratings attract better applicants.">
                  <Card className="cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all" onClick={() => setActiveTab("reviews")}>
                    <CardContent className="p-4 text-center">
                      <p className="text-2xl font-bold text-primary">{clinic.rating}</p>
                      <p className="text-xs text-muted-foreground">Clinic Rating</p>
                    </CardContent>
                  </Card>
                </HelpTooltip>
              </div>

              <Card>
                <CardHeader><CardTitle className="text-base">Pending applicants</CardTitle></CardHeader>
                <CardContent>
                  {pendingApps === 0 ? (
                    <div className="text-center">
                      <p className="text-sm text-muted-foreground">No applicants waiting right now.</p>
                      <Button size="sm" className="mt-3" onClick={() => setActiveTab("positions")}>
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Post a position
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {allApplications.filter((a) => a.status === "pending").map((app) => (
                        <div key={app.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9">
                              <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">{app.worker.initials}</AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-sm font-medium">{app.worker.firstName} {app.worker.lastName}</p>
                              <p className="text-xs text-muted-foreground">{app.worker.specialty} &middot; {app.job.title} &middot; {app.job.dates}</p>
                              <div className="mt-0.5 flex items-center gap-1">
                                <Star className="h-3 w-3 fill-primary text-primary" />
                                <span className="text-xs font-medium">{app.worker.rating}</span>
                              </div>
                            </div>
                          </div>
                          <ApplicationRespondButtons
                            applicationId={app.id}
                            clinicId={clinic.id}
                            workerName={`${app.worker.firstName} ${app.worker.lastName}`}
                            jobTitle={app.job.title}
                            jobDates={app.job.dates}
                            onDone={() => onRefresh?.()}
                            compact
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {flags.reviews && reviews.length > 0 && (
                <Card>
                  <CardHeader><CardTitle className="text-base">Latest Reviews</CardTitle></CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {reviews.slice(0, 2).map((review) => (
                        <div key={review.id} className="rounded-lg border p-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">{review.fromName}</span>
                            <div className="flex items-center gap-1">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star key={i} className={`h-3 w-3 ${i < review.rating ? "fill-primary text-primary" : "text-muted"}`} />
                              ))}
                            </div>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">{review.comment}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{review.date}</p>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Market Rate Insights — Premium Only */}
              {marketRates && marketRates.length > 0 && (
                <Card className="border-primary/20">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-primary" />
                      Market Rate Insights
                      <Badge variant="default" className="text-[10px]">
                        <Crown className="mr-0.5 h-2.5 w-2.5" />
                        Premium
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs text-muted-foreground mb-4">
                      Average hourly rates posted by other clinics in {marketName || "your area"}.
                    </p>
                    <div className="space-y-3">
                      {marketRates.map((r) => (
                        <div key={r.type} className="flex items-center justify-between rounded-lg border p-3">
                          <div>
                            <p className="text-sm font-medium">{r.type}</p>
                            <p className="text-xs text-muted-foreground">{r.count} posting{r.count !== 1 ? "s" : ""}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-bold text-primary">${r.avg}/hr</p>
                            <p className="text-[10px] text-muted-foreground">Range: ${r.min}–${r.max}/hr</p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-[10px] text-muted-foreground">
                      Based on postings from clinics in {marketName || "your market"}. Updated in real-time.
                    </p>
                  </CardContent>
                </Card>
              )}

              {/* Non-premium upsell */}
              {!isPremium && (
                <Card className="border-dashed border-primary/30 hover:border-primary/50 transition-colors">
                  <CardContent className="p-4 flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 shrink-0">
                      <Crown className="h-4 w-4 text-primary" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium">Upgrade to Premium</p>
                      <p className="text-xs text-muted-foreground">
                        Market insights, private reviews, unlimited postings — $89/mo.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={async () => {
                        const { createPremiumCheckout } = await import("@/lib/stripe/actions");
                        const result = await createPremiumCheckout(clinic.id);
                        if (result.url) window.location.href = result.url;
                      }}
                    >
                      Upgrade
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Positions Tab */}
        <TabsContent value="positions">
          <div className="space-y-4">
            {showPostForm ? (
              <PostPositionForm
                clinicId={clinic.id}
                isPremium={isPremium}
                onClose={() => setShowPostForm(false)}
                onPosted={() => {
                  setShowPostForm(false);
                  onRefresh?.();
                }}
              />
            ) : (
              <Card className="border-2 border-dashed border-primary/30 bg-primary/5 hover:border-primary/50 hover:bg-primary/10 transition-colors cursor-pointer" onClick={() => setShowPostForm(true)}>
                <CardContent className="p-6 flex flex-col items-center justify-center text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 mb-3">
                    <Plus className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-lg">Post a New Position</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Need a hygienist, assistant, or dentist? Post your shift and get applicants fast.
                  </p>
                  <Button className="mt-4" size="lg">
                    <Plus className="h-4 w-4 mr-1.5" />
                    Post a Position
                  </Button>
                </CardContent>
              </Card>
            )}
            {[...jobs].sort((a, b) => {
              const rank = (job: (typeof jobs)[number]) => {
                if (isPublicOpenJob(job)) return 0;
                if (isExpiredOpenJob(job)) return 1;
                const order: Record<string, number> = { filled: 2, completed: 3, cancelled: 4 };
                return order[job.status] ?? 5;
              };
              return rank(a) - rank(b);
            }).map((job) => {
              const expired = isExpiredOpenJob(job);
              const config = expired
                ? { label: "Expired", variant: "outline" as const }
                : jobStatusConfig[job.status as JobStatusKey];
              if (editingJob === job.id) {
                return (
                  <EditPositionForm
                    key={job.id}
                    job={job}
                    onClose={() => setEditingJob(null)}
                    onSaved={() => {
                      setEditingJob(null);
                      onRefresh?.();
                    }}
                  />
                );
              }
              return (
                <Card key={job.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{job.title}</h3>
                          <Badge variant={config.variant} className="text-xs">{config.label}</Badge>
                          <Badge variant="outline" className="text-xs">
                            <Users className="mr-1 h-3 w-3" />{job.applications.length} applicant{job.applications.length !== 1 ? "s" : ""}
                          </Badge>
                        </div>
                        <LifecycleStrip status={job.status} className="mt-2" compact />
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{job.dates}</span>
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{job.hours}</span>
                        </div>
                        <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{job.description}</p>
                        {job.applications.length > 0 && (
                          <div className="mt-3 space-y-2">
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Applicants</p>
                            {job.applications.map((app) => {
                              const aConfig = appStatusConfig[app.status as StatusKey];
                              return (
                                <div key={app.id} className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
                                  <div className="flex items-center gap-2">
                                    <Avatar className="h-7 w-7">
                                      <AvatarFallback className="bg-primary/10 text-primary text-[10px] font-semibold">{app.worker.initials}</AvatarFallback>
                                    </Avatar>
                                    <div>
                                      <p className="text-xs font-medium">{app.worker.firstName} {app.worker.lastName}</p>
                                      <p className="text-[10px] text-muted-foreground">{app.worker.specialty} &middot; {app.worker.rating} stars</p>
                                    </div>
                                  </div>
                                  <Badge variant={aConfig.variant} className="text-[10px]">{aConfig.label}</Badge>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className="text-sm font-bold text-primary">{job.rate}</span>
                        <p className="text-xs text-muted-foreground">{formatRelativePostedTime(job.createdAt)}</p>
                        <JobStatusActions
                          jobId={job.id}
                          clinicId={clinic.id}
                          status={job.status}
                          pendingCount={job.applications.filter((a) => a.status === "pending").length}
                          onDone={() => onRefresh?.()}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingJob(job.id)}
                        >
                          <Pencil className="h-3 w-3 mr-1" />
                          Edit
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Messages inbox */}
        {flags.messages ? (
        <TabsContent value="messages">
          <MessagesInbox
            threads={messageThreads}
            currentRole="clinic"
            currentName={clinic.name}
            currentId={clinic.id}
            emptyActionLabel="Post a position"
            onEmptyAction={() => setActiveTab("positions")}
            initialApplicationId={openApplicationId}
            onThreadOpened={() => onRefresh?.()}
          />
        </TabsContent>
        ) : null}

        {/* Applicants Tab */}
        <TabsContent value="applications">
          <div className="space-y-4">
            {allApplications.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No applicants yet"
                description="Post a position to start receiving applications from dental professionals."
                actionLabel="Post a position"
                onAction={() => setActiveTab("positions")}
                tip="Shifts posted early in the week often fill faster."
                illustration
              />
            ) : (
              allApplications.map((app) => {
                const aConfig = appStatusConfig[app.status as StatusKey];
                const unread =
                  app.messages?.filter((m: { senderRole: string; readAt: Date | null }) => m.senderRole === "worker" && !m.readAt).length || 0;
                if (flags.reviews && reviewingApp === app.id) {
                  return (
                    <div key={app.id}>
                      <ReviewForm
                        fromClinicId={clinic.id}
                        fromRole="clinic"
                        fromName={clinic.name}
                        toWorkerId={app.worker.id}
                        toRole="worker"
                        toName={`${app.worker.firstName} ${app.worker.lastName}`}
                        jobId={app.job.id}
                        jobTitle={app.job.title}
                        canWritePrivate={isPremium}
                        onClose={() => setReviewingApp(null)}
                        onSubmitted={() => {
                          setReviewingApp(null);
                          onRefresh?.();
                        }}
                      />
                    </div>
                  );
                }
                return (
                  <Card key={app.id}>
                    <CardContent className="p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-3">
                          <Avatar className="h-11 w-11">
                            <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">{app.worker.initials}</AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold">{app.worker.firstName} {app.worker.lastName}</h3>
                              <Badge variant={aConfig.variant} className="text-xs">{aConfig.label}</Badge>
                              {flags.messages && unread > 0 && (
                                <Badge variant="default" className="text-[10px]">{unread} new message{unread !== 1 ? "s" : ""}</Badge>
                              )}
                            </div>
                            <p className="text-xs text-primary font-medium">{app.worker.specialty}</p>
                            <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{app.worker.location}</span>
                              {flags.reviews ? (
                                <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-primary text-primary" />{app.worker.rating} ({app.worker.reviewCount} reviews)</span>
                              ) : null}
                              <span>{app.worker.experience} exp</span>
                            </div>
                            {flags.credentials ? (
                            <CredentialTrustSummary
                              className="mt-2"
                              credentials={
                                (
                                  app.worker as {
                                    credentials?: {
                                      verified: boolean;
                                      expiresAt: Date | null;
                                      fileUrl: string | null;
                                    }[];
                                  }
                                ).credentials ?? []
                              }
                            />
                            ) : null}
                            <div className="mt-2 rounded-md bg-muted/50 px-3 py-2">
                              <p className="text-xs text-muted-foreground">
                                <span className="font-medium">For:</span> {app.job.title} &middot; {app.job.dates}
                                {isExpiredOpenJob(app.job) ? " · Expired" : ""}
                              </p>
                              <LifecycleStrip status={app.job.status} className="mt-1.5" compact />
                              <p className="mt-1 text-xs text-muted-foreground italic">&ldquo;{app.coverNote}&rdquo;</p>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-stretch gap-2 sm:items-end">
                          <span className="text-xs text-muted-foreground">Applied {app.appliedDate}</span>
                          {app.status === "pending" && (
                            <ApplicationRespondButtons
                              applicationId={app.id}
                              clinicId={clinic.id}
                              workerName={`${app.worker.firstName} ${app.worker.lastName}`}
                              jobTitle={app.job.title}
                              jobDates={app.job.dates}
                              onDone={() => onRefresh?.()}
                            />
                          )}
                          {flags.reviews && app.status === "accepted" && app.job.status === "completed" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="mt-1"
                              onClick={() => setReviewingApp(app.id)}
                            >
                              <MessageSquarePlus className="h-3.5 w-3.5 mr-1" />
                              Review professional
                            </Button>
                          )}
                        </div>
                      </div>
                      {flags.messages && (app.status === "pending" || app.status === "accepted") && (
                        <MessageThread
                          applicationId={app.id}
                          currentRole="clinic"
                          currentName={clinic.name}
                          currentId={clinic.id}
                          otherName={`${app.worker.firstName} ${app.worker.lastName}`}
                          unreadCount={unread}
                          defaultOpen={unread > 0}
                        />
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>

        {/* Reviews Tab (received + given) */}
        {flags.reviews ? (
        <TabsContent value="reviews">
          <div className="mb-4 flex gap-2">
            <Button
              size="sm"
              variant={reviewView === "received" ? "default" : "outline"}
              onClick={() => setReviewView("received")}
            >
              Received ({reviews.length})
            </Button>
            <Button
              size="sm"
              variant={reviewView === "given" ? "default" : "outline"}
              onClick={() => setReviewView("given")}
            >
              Given ({reviewsGiven.length})
            </Button>
          </div>
          <div className="space-y-4">
            {reviewView === "received" ? (
              reviews.length === 0 ? (
                <EmptyState
                  icon={Star}
                  title="No reviews yet"
                  description="Reviews from professionals who work with you will show up here."
                  tip="Clear communication and fair shifts help build your clinic rating."
                />
              ) : (
                reviews.map((review) => (
                  <Card key={review.id}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">{review.fromName}</span>
                            {review.isPrivate && <PrivateBadge />}
                            <div className="flex items-center gap-0.5">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star key={i} className={`h-3.5 w-3.5 ${i < review.rating ? "fill-primary text-primary" : "text-muted"}`} />
                              ))}
                            </div>
                          </div>
                          <p className="mt-2 text-sm text-muted-foreground">{review.comment}</p>
                          {review.job && (
                            <p className="mt-2 text-xs text-muted-foreground">
                              <Briefcase className="inline h-3 w-3 mr-1" />{review.job.title} &middot; {review.job.dates}
                            </p>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">{review.date}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )
            ) : reviewsGiven.length === 0 ? (
              <EmptyState
                icon={Star}
                title="You haven't written any reviews yet"
                description="After a shift is completed, you can review the professional you booked."
              />
            ) : (
              reviewsGiven.map((review) => (
                <div key={review.id}>
                  {editingReview === review.id ? (
                    <ReviewEditForm
                      reviewId={review.id}
                      currentRating={review.rating}
                      currentComment={review.comment}
                      currentIsPrivate={review.isPrivate}
                      canTogglePrivate={isPremium}
                      targetName={review.fromName}
                      fromRole="clinic"
                      onClose={() => setEditingReview(null)}
                      onSaved={() => {
                        setEditingReview(null);
                        onRefresh?.();
                      }}
                    />
                  ) : (
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground">Your review of</span>
                              <span className="font-semibold">{review.fromName}</span>
                              {review.isPrivate && <PrivateBadge />}
                              <div className="flex items-center gap-0.5">
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <Star key={i} className={`h-3.5 w-3.5 ${i < review.rating ? "fill-primary text-primary" : "text-muted"}`} />
                                ))}
                              </div>
                            </div>
                            <p className="mt-2 text-sm text-muted-foreground">{review.comment}</p>
                            {review.job && (
                              <p className="mt-2 text-xs text-muted-foreground">
                                <Briefcase className="inline h-3 w-3 mr-1" />{review.job.title} &middot; {review.job.dates}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <span className="text-xs text-muted-foreground">{review.date}</span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditingReview(review.id)}
                            >
                              <Pencil className="h-3 w-3 mr-1" />
                              Edit
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              ))
            )}
          </div>
        </TabsContent>
        ) : null}

        {/* Billing Tab */}
        <TabsContent value="billing">
          <BillingTab
            clinicId={clinic.id}
            isPremium={isPremium}
            isPaidPremium={clinic.premiumTier}
            trialDaysLeft={trialDaysLeft}
          />
        </TabsContent>

        {/* Settings Tab */}
        <TabsContent value="settings">
          <div className="max-w-lg space-y-6">
            <ClinicEmailPreferences
              marketingOptIn={clinic.marketingOptIn}
              suppressed={emailSuppressed}
              onSaved={onRefresh}
            />
            <ChangePassword />
          </div>
        </TabsContent>
      </Tabs>

      <DashboardMobileNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        items={clinicMobileNavItems({
          pendingApps,
          unreadMessages: flags.messages ? totalUnreadMessages : 0,
          messagesEnabled: flags.messages,
        })}
        moreItems={clinicMobileMoreItems({ reviewsEnabled: flags.reviews })}
        moreTitle="More"
        moreDescription="Reviews, billing, and account"
      />
    </div>
  );
}
