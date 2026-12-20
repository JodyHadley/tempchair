"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { WorkerProfileEdit } from "./worker-profile-edit";
import { ReviewForm, PrivateBadge } from "./review-form";
import { ReviewEditForm } from "./review-edit-form";
import { CredentialVault } from "./credential-vault";
import { MessageThread } from "./message-thread";
import { ChangePassword } from "./change-password";
import { WorkerEmailPreferences } from "./worker-email-preferences";
import { EmptyState } from "./empty-state";
import { OnboardingChecklist } from "./onboarding-checklist";
import { MessagesInbox } from "./messages-inbox";
import {
  NextActionsPanel,
  buildWorkerNextActions,
} from "./next-actions";
import { DashboardTabsScroll } from "./dashboard-tabs-scroll";
import {
  DashboardMobileNav,
  MobileMoreFooterLink,
  workerMobileMoreItems,
  workerMobileNavItems,
} from "./dashboard-mobile-nav";
import { LifecycleStrip } from "./lifecycle-strip";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatRelativePostedTime } from "@/lib/jobs/posted-time";
import { isExpiredOpenJob } from "@/lib/jobs/expiration";
import {
  Star,
  MapPin,
  CalendarDays,
  Clock,
  Building2,
  Briefcase,
  Pencil,
  MessageSquarePlus,
  CheckCircle2,
  XCircle,
  ClockIcon,
} from "lucide-react";
import type { getWorkerDashboardData } from "@/lib/db/actions";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags/keys";

type DashboardData = Awaited<ReturnType<typeof getWorkerDashboardData>>;

type StatusKey = "pending" | "accepted" | "rejected" | "withdrawn";

const statusConfig: Record<StatusKey, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: typeof CheckCircle2 }> = {
  pending: { label: "Pending", variant: "outline", icon: ClockIcon },
  accepted: { label: "Accepted", variant: "default", icon: CheckCircle2 },
  rejected: { label: "Declined", variant: "destructive", icon: XCircle },
  withdrawn: { label: "Withdrawn", variant: "secondary", icon: XCircle },
};

export function WorkerDashboard({ data, onRefresh }: { data: DashboardData; onRefresh?: () => void }) {
  const { worker, applications, reviews, reviewsGiven, credentials } = data;
  const flags = data.featureFlags ?? DEFAULT_FEATURE_FLAGS;
  const searchParams = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [reviewingShift, setReviewingShift] = useState<string | null>(null);
  const [editingReview, setEditingReview] = useState<string | null>(null);
  const tabParam = searchParams.get("tab");
  const urlTab =
    (tabParam === "messages" && flags.messages) ||
    tabParam === "applications" ||
    tabParam === "shifts" ||
    (tabParam === "credentials" && flags.credentials) ||
    (tabParam === "reviews" && flags.reviews) ||
    tabParam === "settings"
      ? tabParam
      : null;
  const [activeTab, setActiveTab] = useState(urlTab ?? "overview");
  const [seenUrlTab, setSeenUrlTab] = useState(urlTab);
  const [reviewView, setReviewView] = useState<"received" | "given">("received");
  const [withdrawId, setWithdrawId] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [now] = useState(() => Date.now());

  if (seenUrlTab !== urlTab) {
    setSeenUrlTab(urlTab);
    if (urlTab) setActiveTab(urlTab);
  }

  if (!worker) return null;

  const upcomingShifts = applications.filter(
    (a) => a.status === "accepted" && (a.job.status === "filled" || a.job.status === "open"),
  );

  const completedShifts = applications.filter(
    (a) => a.status === "accepted" && a.job.status === "completed",
  );

  const pendingApps = applications.filter((a) => a.status === "pending").length;
  const profileComplete =
    Boolean(worker.bio?.trim()) &&
    worker.bio.length > 20 &&
    Boolean(worker.location?.trim()) &&
    Boolean(worker.hourlyRate?.trim()) &&
    Boolean(worker.experience?.trim());

  const messageThreads = applications
    .filter((a) => a.status === "pending" || a.status === "accepted")
    .map((app) => {
      const msgs = app.messages ?? [];
      const unread = msgs.filter(
        (m: { senderRole: string; readAt: Date | null }) =>
          m.senderRole === "clinic" && !m.readAt,
      ).length;
      const last = [...msgs].sort(
        (a: { createdAt: Date }, b: { createdAt: Date }) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )[0];
      return {
        applicationId: app.id,
        jobTitle: app.job.title,
        jobDates: app.job.dates,
        otherName: app.job.clinic.name,
        otherInitials: app.job.clinic.initials,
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

  const expiringCredentials = credentials.filter((c) => {
    if (!c.expiresAt) return false;
    const days = Math.ceil(
      (new Date(c.expiresAt).getTime() - now) / (1000 * 60 * 60 * 24),
    );
    return days <= 30;
  }).length;

  const reviewedJobIds = new Set(reviewsGiven.map((r) => r.jobId));
  const completedNeedingReview = completedShifts.filter(
    (a) => !reviewedJobIds.has(a.job.id),
  ).length;

  const nextActions = buildWorkerNextActions({
    profileComplete,
    credentialsCount: flags.credentials ? credentials.length : 1,
    applicationsCount: applications.length,
    pendingApps,
    upcomingShifts,
    unreadMessages: flags.messages ? totalUnreadMessages : 0,
    expiringCredentials: flags.credentials ? expiringCredentials : 0,
    completedNeedingReview: flags.reviews ? completedNeedingReview : 0,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-medium tracking-[-0.035em]">
          Welcome back, {worker.firstName}
        </h1>
        <p className="mt-1 text-muted-foreground">
          Your applications, shifts, and schedule.
        </p>
      </div>

      <OnboardingChecklist
        profileId={worker.id}
        role="worker"
        onTabChange={setActiveTab}
        steps={[
          {
            id: "profile",
            label: "Complete your profile",
            done: profileComplete,
            action: { type: "tab", value: "overview" },
            actionLabel: "Edit profile",
          },
          ...(flags.credentials
            ? [{
                id: "credential",
                label: "Add a credential",
                done: credentials.length > 0,
                action: { type: "tab" as const, value: "credentials" },
                actionLabel: "Add credential",
              }]
            : []),
          {
            id: "apply",
            label: "Apply to a position",
            done: applications.length > 0,
            action: { type: "href", href: "/jobs" },
            actionLabel: "Browse jobs",
          },
        ]}
      />

      <Tabs value={activeTab} onValueChange={(v) => v && setActiveTab(v)}>
        {/* Desktop / tablet: full tab list with scroll fades. Hidden on small phones (bottom nav). */}
        <div className="mb-6 hidden md:block">
          <DashboardTabsScroll className="mb-0">
            <TabsList variant="line" className="mb-0 w-max min-w-full justify-start">
              <TabsTrigger value="overview" className="px-3">Overview</TabsTrigger>
              <TabsTrigger value="applications" className="px-3">
                Applications ({applications.length})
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
              <TabsTrigger value="shifts" className="px-3">Shifts</TabsTrigger>
              {flags.reviews ? (
                <TabsTrigger value="reviews" className="px-3">
                  Reviews ({reviews.length + reviewsGiven.length})
                </TabsTrigger>
              ) : null}
              {flags.credentials ? (
                <TabsTrigger value="credentials" className="px-3">
                  Credentials ({credentials.length})
                </TabsTrigger>
              ) : null}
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
                <WorkerProfileEdit
                  worker={worker}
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
                    <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">
                      {worker.initials}
                    </AvatarFallback>
                  </Avatar>
                  <h2 className="mt-4 text-lg font-semibold">
                    {worker.firstName} {worker.lastName}
                  </h2>
                  <p className="text-sm text-primary font-medium">{worker.specialty}</p>
                  <div className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />
                    {worker.location}
                  </div>
                  {flags.reviews ? (
                    <div className="mt-1 flex items-center gap-1 text-sm">
                      <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                      <span className="font-medium">{worker.rating}</span>
                      <span className="text-muted-foreground">({worker.reviewCount} reviews)</span>
                    </div>
                  ) : null}
                  <Separator className="my-4" />
                  <div className="w-full text-left space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Experience</p>
                    <p className="text-sm">{worker.experience}</p>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mt-3">Rate</p>
                    <p className="text-sm font-medium text-primary">{worker.hourlyRate}</p>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mt-3">Certifications</p>
                    <div className="flex flex-wrap gap-1.5">
                      {worker.certifications.map((c) => (
                        <Badge key={c} variant="secondary" className="text-xs">{c}</Badge>
                      ))}
                    </div>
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
                <HelpTooltip text="Shifts you've worked and completed. Click to see your shift history and leave reviews.">
                  <Card className="cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all" onClick={() => setActiveTab("shifts")}>
                    <CardContent className="p-4 text-center">
                      <p className="text-2xl font-bold text-primary">{completedShifts.length}</p>
                      <p className="text-xs text-muted-foreground">Completed Shifts</p>
                    </CardContent>
                  </Card>
                </HelpTooltip>
                <HelpTooltip text="Confirmed shifts you have coming up. Click to see dates, locations, and clinic details.">
                  <Card className="cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all" onClick={() => setActiveTab("shifts")}>
                    <CardContent className="p-4 text-center">
                      <p className="text-2xl font-bold text-primary">{upcomingShifts.length}</p>
                      <p className="text-xs text-muted-foreground">Upcoming Shifts</p>
                    </CardContent>
                  </Card>
                </HelpTooltip>
                <HelpTooltip text="Applications waiting for a clinic's response. Click to view their status.">
                  <Card className="cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all" onClick={() => setActiveTab("applications")}>
                    <CardContent className="p-4 text-center">
                      <p className="text-2xl font-bold text-primary">{pendingApps}</p>
                      <p className="text-xs text-muted-foreground">Awaiting reply</p>
                    </CardContent>
                  </Card>
                </HelpTooltip>
                <HelpTooltip text="Your average rating from clinics you've worked with. Higher ratings help you stand out to new clinics.">
                  <Card className="cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all" onClick={() => setActiveTab("reviews")}>
                    <CardContent className="p-4 text-center">
                      <p className="text-2xl font-bold text-primary">{worker.rating}</p>
                      <p className="text-xs text-muted-foreground">Avg Rating</p>
                    </CardContent>
                  </Card>
                </HelpTooltip>
              </div>

              <Card>
                <CardHeader><CardTitle className="text-base">Upcoming shifts</CardTitle></CardHeader>
                <CardContent>
                  {upcomingShifts.length === 0 ? (
                    <div className="text-center">
                      <p className="text-sm text-muted-foreground">No upcoming shifts yet.</p>
                      <Link href="/jobs" className={cn(buttonVariants({ size: "sm" }), "mt-3")}>
                        Browse open positions
                      </Link>
                      <p className="mt-2 text-xs text-muted-foreground">Profiles with credentials stand out to clinics.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {upcomingShifts.map((a) => (
                        <div key={a.id} className="flex items-center justify-between rounded-lg border p-3">
                          <div>
                            <p className="font-medium">{a.job.title}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1"><Building2 className="h-3 w-3" />{a.job.clinic.name}</span>
                              <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{a.job.dates}</span>
                              <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{a.job.hours}</span>
                            </div>
                          </div>
                          <span className="text-sm font-bold text-primary">{a.job.rate}</span>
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
            </div>
          </div>
        </TabsContent>

        {/* Messages inbox */}
        {flags.messages ? (
        <TabsContent value="messages">
          <MessagesInbox
            threads={messageThreads}
            currentRole="worker"
            currentName={`${worker.firstName} ${worker.lastName}`}
            currentId={worker.id}
            emptyActionLabel="Browse open positions"
            emptyActionHref="/jobs"
            initialApplicationId={openApplicationId}
            onThreadOpened={() => onRefresh?.()}
          />
        </TabsContent>
        ) : null}

        {/* Applications Tab */}
        <TabsContent value="applications">
          <div className="space-y-4">
            {applications.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="You haven't applied to any positions yet"
                description="Browse open shifts at clinics near you and apply in minutes."
                actionLabel="Browse open positions"
                href="/jobs"
                tip="Profiles with credentials get more attention from clinics."
                illustration
              />
            ) : (
              applications.map((app) => {
                const config = statusConfig[app.status as StatusKey];
                const StatusIcon = config.icon;
                const unread =
                  app.messages?.filter((m: { senderRole: string; readAt: Date | null }) => m.senderRole === "clinic" && !m.readAt).length || 0;
                return (
                  <Card key={app.id}>
                    <CardContent className="p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">{app.job.title}</h3>
                            <Badge variant={config.variant} className="text-xs">
                              <StatusIcon className="mr-1 h-3 w-3" />{config.label}
                            </Badge>
                            {unread > 0 && (
                              <Badge variant="default" className="text-[10px]">{unread} new message{unread !== 1 ? "s" : ""}</Badge>
                            )}
                            {isExpiredOpenJob(app.job) && (
                              <Badge variant="outline" className="text-[10px]">Expired</Badge>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><Building2 className="h-3 w-3" />{app.job.clinic.name}</span>
                            <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{app.job.dates}</span>
                            <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{app.job.hours}</span>
                            <span>Posted {formatRelativePostedTime(app.job.createdAt)}</span>
                          </div>
                          <LifecycleStrip status={app.job.status} className="mt-2" compact />
                          <p className="mt-2 text-sm text-muted-foreground italic">&ldquo;{app.coverNote}&rdquo;</p>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <span className="text-sm font-bold text-primary">{app.job.rate}</span>
                          <p className="text-xs text-muted-foreground">Applied {app.appliedDate}</p>
                          {app.status === "pending" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setWithdrawId(app.id)}
                            >
                              Withdraw
                            </Button>
                          )}
                        </div>
                      </div>
                      {flags.messages && (app.status === "pending" || app.status === "accepted") && (
                        <MessageThread
                          applicationId={app.id}
                          currentRole="worker"
                          currentName={`${worker.firstName} ${worker.lastName}`}
                          currentId={worker.id}
                          otherName={app.job.clinic.name}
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

        {/* Shifts Tab */}
        <TabsContent value="shifts">
          <div className="space-y-6">
            {upcomingShifts.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Upcoming</h3>
                <div className="space-y-3">
                  {upcomingShifts.map((a) => (
                    <Card key={a.id}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-semibold">{a.job.title}</h3>
                            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1"><Building2 className="h-3 w-3" />{a.job.clinic.name}</span>
                              <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{a.job.clinic.location}</span>
                              <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{a.job.dates}</span>
                              <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{a.job.hours}</span>
                            </div>
                            <LifecycleStrip status={a.job.status} className="mt-2" compact />
                          </div>
                          <Badge variant="default">Confirmed</Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
            {completedShifts.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Completed</h3>
                <div className="space-y-3">
                  {completedShifts.map((a) => (
                    <div key={a.id}>
                      {flags.reviews && reviewingShift === a.id ? (
                        <ReviewForm
                          fromWorkerId={worker.id}
                          fromRole="worker"
                          fromName={`${worker.firstName} ${worker.lastName}`}
                          toClinicId={a.job.clinicId}
                          toRole="clinic"
                          toName={a.job.clinic.name}
                          jobId={a.job.id}
                          jobTitle={a.job.title}
                          canWritePrivate={true}
                          onClose={() => setReviewingShift(null)}
                          onSubmitted={() => {
                            setReviewingShift(null);
                            onRefresh?.();
                          }}
                        />
                      ) : (
                        <Card className="opacity-80">
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div>
                                <h3 className="font-semibold">{a.job.title}</h3>
                                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                  <span className="flex items-center gap-1"><Building2 className="h-3 w-3" />{a.job.clinic.name}</span>
                                  <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{a.job.dates}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {flags.reviews ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setReviewingShift(a.id)}
                                  >
                                    <MessageSquarePlus className="h-3.5 w-3.5 mr-1" />
                                    Review
                                  </Button>
                                ) : null}
                                <Badge variant="secondary">Completed</Badge>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {upcomingShifts.length === 0 && completedShifts.length === 0 && (
              <EmptyState
                icon={CalendarDays}
                title="No shifts yet"
                description="Apply to open positions to get your first confirmed shift."
                actionLabel="Browse open positions"
                href="/jobs"
                illustration
              />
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
                  description="Complete shifts to start building your reputation with clinics."
                  actionLabel="Browse open positions"
                  href="/jobs"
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
                description="After a completed shift, you can review the clinic."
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
                      canTogglePrivate={true}
                      targetName={review.toRole === "clinic" ? "clinic" : "dental professional"}
                      fromRole="worker"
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
                              <span className="font-semibold">{review.toRole === "clinic" ? review.fromName : review.fromName}</span>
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

        {/* Credentials Tab */}
        {flags.credentials ? (
        <TabsContent value="credentials">
          <CredentialVault
            credentials={credentials}
            workerId={worker.id}
            specialty={worker.specialty}
            onRefresh={onRefresh}
          />
        </TabsContent>
        ) : null}

        {/* Settings Tab */}
        <TabsContent value="settings">
          <div className="max-w-lg space-y-6">
            <WorkerEmailPreferences
              jobAlertsOptIn={worker.jobAlertsOptIn}
              marketingOptIn={worker.marketingOptIn}
              suppressed={data.emailSuppressed}
              onSaved={onRefresh}
            />
            <ChangePassword />
          </div>
        </TabsContent>
      </Tabs>

      <DashboardMobileNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        items={workerMobileNavItems({
          unreadMessages: flags.messages ? totalUnreadMessages : 0,
          messagesEnabled: flags.messages,
        })}
        moreItems={workerMobileMoreItems({
          credentialsEnabled: flags.credentials,
          reviewsEnabled: flags.reviews,
        })}
        moreTitle="More"
        moreDescription="Shifts, credentials, reviews, and account"
        moreFooter={
          <MobileMoreFooterLink href="/jobs">Browse open jobs</MobileMoreFooterLink>
        }
      />

      <ConfirmDialog
        open={!!withdrawId}
        onOpenChange={(open) => !open && !withdrawing && setWithdrawId(null)}
        title="Withdraw application?"
        description="The clinic will no longer see this application as pending. You can apply again later if the position is still open."
        confirmLabel="Withdraw"
        variant="destructive"
        loading={withdrawing}
        onConfirm={async () => {
          if (!withdrawId) return;
          setWithdrawing(true);
          try {
            const { withdrawApplication } = await import("@/lib/db/actions");
            const result = await withdrawApplication(withdrawId, worker.id);
            if (result.success) {
              toast.success("Application withdrawn");
              setWithdrawId(null);
              onRefresh?.();
            } else {
              toast.error(result.error || "Could not withdraw");
            }
          } catch {
            toast.error("Could not withdraw application");
          } finally {
            setWithdrawing(false);
          }
        }}
      />
    </div>
  );
}
