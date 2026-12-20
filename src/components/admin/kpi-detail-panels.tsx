"use client";

import { useState, useEffect, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Users, Building2, Briefcase, FileText, MessageSquare, Star,
  DollarSign, Crown, ShieldCheck, ChevronDown, ChevronUp, X,
} from "lucide-react";
import {
  getSignupDetails,
  getJobDetails,
  getApplicationDetails,
  getRevenueDetails,
  getEngagementDetails,
} from "@/lib/db/admin-kpi-actions";
import { displayJobStatus, isExpiredOpenJob } from "@/lib/jobs/expiration";

type Panel = "signups" | "jobs" | "applications" | "revenue" | "engagement" | null;
type PanelId = Exclude<Panel, null>;
type SignupDetails = Awaited<ReturnType<typeof getSignupDetails>>;
type JobDetails = Awaited<ReturnType<typeof getJobDetails>>;
type ApplicationDetails = Awaited<ReturnType<typeof getApplicationDetails>>;
type RevenueDetails = Awaited<ReturnType<typeof getRevenueDetails>>;
type EngagementDetails = Awaited<ReturnType<typeof getEngagementDetails>>;

type KpiMetrics = {
  totalWorkers: number;
  recentWorkers: number;
  claimedClinics: number;
  recentClinics: number;
  openJobs: number;
  totalJobs: number;
  pendingApplications: number;
  totalApplications: number;
  revenueTotal: number;
  revenue30d: number;
  premiumSubscribers: number;
  totalMessages: number;
  totalReviews: number;
  totalCredentials: number;
  totalClinics: number;
};

type DetailState =
  | { panel: "signups"; data: SignupDetails }
  | { panel: "jobs"; data: JobDetails }
  | { panel: "applications"; data: ApplicationDetails }
  | { panel: "revenue"; data: RevenueDetails }
  | { panel: "engagement"; data: EngagementDetails };

export function KpiDetailPanels({ metrics }: { metrics: KpiMetrics }) {
  const [activePanel, setActivePanel] = useState<Panel>(null);

  function toggle(panel: Panel) {
    setActivePanel(activePanel === panel ? null : panel);
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard icon={Users} value={metrics.totalWorkers} label="Dental Professionals" sub={metrics.recentWorkers > 0 ? `+${metrics.recentWorkers} this week` : undefined} active={activePanel === "signups"} onClick={() => toggle("signups")} />
        <KpiCard icon={Building2} value={metrics.claimedClinics} label="Active Clinics" sub={metrics.recentClinics > 0 ? `+${metrics.recentClinics} this week` : undefined} active={activePanel === "signups"} onClick={() => toggle("signups")} />
        <KpiCard icon={Briefcase} value={metrics.openJobs} label="Open Jobs" sub={`${metrics.totalJobs} total`} active={activePanel === "jobs"} onClick={() => toggle("jobs")} />
        <KpiCard icon={FileText} value={metrics.pendingApplications} label="Pending Apps" sub={`${metrics.totalApplications} total`} active={activePanel === "applications"} onClick={() => toggle("applications")} />
        <KpiCard icon={DollarSign} value={`$${(metrics.revenueTotal / 100).toFixed(0)}`} label="Total Revenue" sub={`$${(metrics.revenue30d / 100).toFixed(0)} last 30d`} active={activePanel === "revenue"} onClick={() => toggle("revenue")} />
        <KpiCard icon={Crown} value={metrics.premiumSubscribers} label="Premium Subs" active={activePanel === "revenue"} onClick={() => toggle("revenue")} />
      </div>

      {/* Activity Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <MiniKpi icon={MessageSquare} value={metrics.totalMessages} label="Messages" active={activePanel === "engagement"} onClick={() => toggle("engagement")} />
        <MiniKpi icon={Star} value={metrics.totalReviews} label="Reviews" active={activePanel === "engagement"} onClick={() => toggle("engagement")} />
        <MiniKpi icon={ShieldCheck} value={metrics.totalCredentials} label="Credentials" active={activePanel === "engagement"} onClick={() => toggle("engagement")} />
        <MiniKpi icon={Building2} value={metrics.totalClinics - metrics.claimedClinics} label="Unclaimed" active={activePanel === "signups"} onClick={() => toggle("signups")} />
      </div>

      {/* Detail Panel */}
      {activePanel && (
        <DetailPanel panel={activePanel} onClose={() => setActivePanel(null)} />
      )}
    </div>
  );
}

function KpiCard({ icon: Icon, value, label, sub, active, onClick }: {
  icon: LucideIcon; value: string | number; label: string; sub?: string; active: boolean; onClick: () => void;
}) {
  return (
    <Card
      className={`cursor-pointer transition-all hover:shadow-md ${active ? "ring-2 ring-primary border-primary" : "hover:border-primary/40"}`}
      onClick={onClick}
    >
      <CardContent className="p-4 text-center">
        <Icon className="mx-auto h-5 w-5 text-primary mb-1" />
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-[10px] text-muted-foreground">{label}</p>
        {sub && <p className="text-[9px] text-muted-foreground">{sub}</p>}
        <ChevronDown className={`mx-auto h-3 w-3 mt-1 text-muted-foreground transition-transform ${active ? "rotate-180" : ""}`} />
      </CardContent>
    </Card>
  );
}

function MiniKpi({ icon: Icon, value, label, active, onClick }: {
  icon: LucideIcon; value: number; label: string; active: boolean; onClick: () => void;
}) {
  return (
    <Card
      className={`cursor-pointer transition-all hover:shadow-sm ${active ? "ring-2 ring-primary border-primary" : "hover:border-primary/40"}`}
      onClick={onClick}
    >
      <CardContent className="p-3 flex items-center gap-3">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <div>
          <p className="text-lg font-bold">{value}</p>
          <p className="text-[10px] text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function DetailPanel({ panel, onClose }: { panel: PanelId; onClose: () => void }) {
  const [state, setState] = useState<DetailState | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let next: DetailState;
      switch (panel) {
        case "signups":
          next = { panel, data: await getSignupDetails() };
          break;
        case "jobs":
          next = { panel, data: await getJobDetails() };
          break;
        case "applications":
          next = { panel, data: await getApplicationDetails() };
          break;
        case "revenue":
          next = { panel, data: await getRevenueDetails() };
          break;
        case "engagement":
          next = { panel, data: await getEngagementDetails() };
          break;
      }
      if (!cancelled) setState(next);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [panel]);

  const ready = state?.panel === panel ? state : null;

  const titles: Record<PanelId, string> = {
    signups: "Users & Signups",
    jobs: "Job Postings",
    applications: "Applications",
    revenue: "Revenue",
    engagement: "Platform Engagement",
  };

  return (
    <Card className="border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-base">{titles[panel]}</CardTitle>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="min-w-0">
        {!ready ? (
          <div className="animate-pulse space-y-3">
            <div className="h-6 w-48 bg-muted rounded" />
            <div className="h-32 bg-muted rounded" />
          </div>
        ) : (
          renderDetail(ready)
        )}
      </CardContent>
    </Card>
  );
}

const DETAIL_LIST_CLASS =
  "min-w-0 overflow-x-hidden overflow-y-auto space-y-1 px-1 [scrollbar-gutter:stable]";
const DETAIL_ROW_CLASS =
  "flex items-center justify-between gap-3 min-w-0 text-xs border-b pb-1";

function DetailScrollList({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`${DETAIL_LIST_CLASS} ${className ?? ""}`}>{children}</div>;
}

function DetailRow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`${DETAIL_ROW_CLASS} ${className ?? ""}`}>{children}</div>;
}

function renderDetail(detail: DetailState) {
  switch (detail.panel) {
    case "signups":
      return <SignupDetail data={detail.data} />;
    case "jobs":
      return <JobDetail data={detail.data} />;
    case "applications":
      return <ApplicationDetail data={detail.data} />;
    case "revenue":
      return <RevenueDetail data={detail.data} />;
    case "engagement":
      return <EngagementDetail data={detail.data} />;
  }
}

function SignupDetail({ data }: { data: SignupDetails }) {
  return (
    <div className="space-y-4">
      {/* 30-day sparkline */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Daily Signups (Last 30 Days)</p>
        <div className="flex items-end gap-0.5 h-16">
          {data.dailySignups.map((day, i: number) => {
            const total = day.workers + day.clinics;
            const maxVal = Math.max(...data.dailySignups.map((d) => d.workers + d.clinics), 1);
            const height = total > 0 ? Math.max((total / maxVal) * 100, 10) : 2;
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-0.5" title={`${day.date}: ${total} signups`}>
                <div className="w-full bg-primary/70 rounded-t-sm" style={{ height: `${height}%` }} />
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[9px] text-muted-foreground mt-1">
          <span>{data.dailySignups[0]?.date}</span>
          <span>{data.dailySignups[data.dailySignups.length - 1]?.date}</span>
        </div>
      </div>

      {/* Recent workers */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Dental Professionals ({data.totalWorkers})</p>
        <DetailScrollList className="max-h-48">
          {data.workers.slice(0, 20).map((w) => (
            <DetailRow key={w.id}>
              <span className="min-w-0 flex-1">{w.firstName} {w.lastName} <span className="text-muted-foreground">— {w.specialty}</span></span>
              <span className="shrink-0 text-muted-foreground">{new Date(w.createdAt).toLocaleDateString()}</span>
            </DetailRow>
          ))}
        </DetailScrollList>
      </div>

      {/* Recent clinics */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Clinics ({data.totalClinics})</p>
        <DetailScrollList className="max-h-48">
          {data.clinics.slice(0, 20).map((c) => (
            <DetailRow key={c.id}>
              <span className="min-w-0 flex-1">{c.name} {c.premiumTier && <Badge variant="default" className="text-[8px] ml-1">Premium</Badge>}</span>
              <span className="shrink-0 text-muted-foreground">{new Date(c.createdAt).toLocaleDateString()}</span>
            </DetailRow>
          ))}
        </DetailScrollList>
      </div>
    </div>
  );
}

function JobDetail({ data }: { data: JobDetails }) {
  return (
    <div className="space-y-4">
      {/* Status breakdown */}
      <div className="grid grid-cols-4 gap-3">
        {Object.entries(data.byStatus).map(([status, count]) => (
          <div key={status} className="rounded-lg bg-muted p-3 text-center">
            <p className="text-lg font-bold">{count as number}</p>
            <p className="text-[10px] text-muted-foreground capitalize">{status}</p>
          </div>
        ))}
      </div>

      {/* Type breakdown */}
      <div className="grid grid-cols-3 gap-3">
        {Object.entries(data.byType).map(([type, count]) => (
          <div key={type} className="rounded-lg border p-3 text-center">
            <p className="text-lg font-bold">{count as number}</p>
            <p className="text-[10px] text-muted-foreground">{type}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">Avg applicants per job: <strong>{data.avgApplicants}</strong></p>

      {/* Job list */}
      <DetailScrollList className="max-h-64">
        {data.jobs.slice(0, 30).map((j) => (
          <DetailRow key={j.id}>
            <div className="min-w-0 flex-1">
              <span className="font-medium">{j.title}</span>
              <span className="text-muted-foreground"> — {j.clinic.name}</span>
              <Badge variant={isExpiredOpenJob(j) ? "outline" : j.status === "open" ? "default" : "secondary"} className="text-[8px] ml-1">
                {isExpiredOpenJob(j) ? "Expired" : displayJobStatus(j)}
              </Badge>
            </div>
            <div className="shrink-0 text-right text-muted-foreground">
              <span>{j._count.applications} apps</span> · <span>{j.rate}</span>
            </div>
          </DetailRow>
        ))}
      </DetailScrollList>
    </div>
  );
}

function ApplicationDetail({ data }: { data: ApplicationDetails }) {
  return (
    <div className="space-y-4">
      {/* Pipeline */}
      <div className="grid grid-cols-4 gap-3">
        <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-center">
          <p className="text-lg font-bold text-amber-700">{data.byStatus.pending}</p>
          <p className="text-[10px] text-muted-foreground">Pending</p>
        </div>
        <div className="rounded-lg bg-green-50 dark:bg-green-900/20 p-3 text-center">
          <p className="text-lg font-bold text-green-700">{data.byStatus.accepted}</p>
          <p className="text-[10px] text-muted-foreground">Accepted</p>
        </div>
        <div className="rounded-lg bg-red-50 dark:bg-red-900/20 p-3 text-center">
          <p className="text-lg font-bold text-red-700">{data.byStatus.rejected}</p>
          <p className="text-[10px] text-muted-foreground">Rejected</p>
        </div>
        <div className="rounded-lg bg-muted p-3 text-center">
          <p className="text-lg font-bold">{data.byStatus.withdrawn}</p>
          <p className="text-[10px] text-muted-foreground">Withdrawn</p>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">Accept rate: <strong>{data.acceptRate}%</strong> ({data.byStatus.accepted} of {data.total})</p>

      {/* Application list */}
      <DetailScrollList className="max-h-64">
        {data.applications.slice(0, 30).map((a) => (
          <DetailRow key={a.id}>
            <div className="min-w-0 flex-1">
              <span className="font-medium">{a.worker.firstName} {a.worker.lastName}</span>
              <span className="text-muted-foreground"> → {a.job.title} at {a.job.clinic.name}</span>
            </div>
            <Badge variant={a.status === "accepted" ? "default" : a.status === "pending" ? "outline" : "secondary"} className="shrink-0 text-[8px]">{a.status}</Badge>
          </DetailRow>
        ))}
      </DetailScrollList>
    </div>
  );
}

function RevenueDetail({ data }: { data: RevenueDetails }) {
  return (
    <div className="space-y-4">
      {/* Revenue breakdown */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 text-center">
          <p className="text-lg font-bold text-primary">${(data.totalRevenue / 100).toFixed(2)}</p>
          <p className="text-[10px] text-muted-foreground">Total Revenue</p>
        </div>
        <div className="rounded-lg border p-3 text-center">
          <p className="text-lg font-bold">${(data.postingRevenue / 100).toFixed(2)}</p>
          <p className="text-[10px] text-muted-foreground">From Postings</p>
        </div>
        <div className="rounded-lg border p-3 text-center">
          <p className="text-lg font-bold">${(data.premiumRevenue / 100).toFixed(2)}</p>
          <p className="text-[10px] text-muted-foreground">From Premium</p>
        </div>
      </div>

      {/* Monthly */}
      {data.monthlyRevenue.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Monthly Revenue</p>
          {data.monthlyRevenue.map((m) => (
            <DetailRow key={m.month} className="mb-1">
              <span className="min-w-0 flex-1">{m.month}</span>
              <span className="shrink-0 font-bold">${(m.amount / 100).toFixed(2)}</span>
            </DetailRow>
          ))}
        </div>
      )}

      {/* Transaction list */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">All Transactions</p>
        <DetailScrollList className="max-h-48">
          {data.payments.map((p) => (
            <DetailRow key={p.id}>
              <div className="min-w-0 flex-1">
                <span>{p.description}</span>
                {p.email && <span className="text-muted-foreground"> — {p.email}</span>}
              </div>
              <div className="shrink-0 text-right">
                <span className="font-bold">${(p.amount / 100).toFixed(2)}</span>
                <span className="text-muted-foreground ml-2">{p.date}</span>
              </div>
            </DetailRow>
          ))}
          {data.payments.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No transactions yet.</p>}
        </DetailScrollList>
      </div>
    </div>
  );
}

function EngagementDetail({ data }: { data: EngagementDetails }) {
  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-4 gap-3">
        <div className="rounded-lg border p-3 text-center">
          <p className="text-lg font-bold">{data.totalMessages}</p>
          <p className="text-[10px] text-muted-foreground">Messages</p>
        </div>
        <div className="rounded-lg border p-3 text-center">
          <p className="text-lg font-bold">{data.totalReviews}</p>
          <p className="text-[10px] text-muted-foreground">Reviews</p>
        </div>
        <div className="rounded-lg border p-3 text-center">
          <p className="text-lg font-bold">{data.totalCredentials}</p>
          <p className="text-[10px] text-muted-foreground">Credentials</p>
        </div>
        <div className="rounded-lg border p-3 text-center">
          <p className="text-lg font-bold">{data.verifiedCredentials}</p>
          <p className="text-[10px] text-muted-foreground">Verified</p>
        </div>
      </div>

      {/* Recent messages */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Recent Messages</p>
        <DetailScrollList className="max-h-40">
          {data.messages.slice(0, 15).map((m) => (
            <DetailRow key={m.id}>
              <div className="truncate min-w-0 flex-1">
                <span className="font-medium">{m.senderName}</span>
                <span className="text-muted-foreground">: {m.content.slice(0, 60)}{m.content.length > 60 ? "..." : ""}</span>
              </div>
              <span className="text-[10px] text-muted-foreground shrink-0">{new Date(m.createdAt).toLocaleDateString()}</span>
            </DetailRow>
          ))}
          {data.messages.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No messages yet.</p>}
        </DetailScrollList>
      </div>

      {/* Recent reviews */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Recent Reviews</p>
        <DetailScrollList className="max-h-40">
          {data.reviews.slice(0, 15).map((r) => (
            <DetailRow key={r.id}>
              <div className="truncate min-w-0 flex-1">
                <span className="font-medium">{r.fromName}</span>
                <span className="text-muted-foreground"> ({r.rating}★{r.isPrivate ? " 🔒" : ""}): {r.comment.slice(0, 50)}{r.comment.length > 50 ? "..." : ""}</span>
              </div>
              <span className="text-[10px] text-muted-foreground shrink-0">{r.date}</span>
            </DetailRow>
          ))}
          {data.reviews.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No reviews yet.</p>}
        </DetailScrollList>
      </div>
    </div>
  );
}
