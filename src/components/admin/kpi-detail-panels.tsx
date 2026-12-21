"use client";

import { useMemo, useState, useEffect, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Users, Building2, Briefcase, FileText, MessageSquare, Star,
  DollarSign, Crown, ShieldCheck, ChevronDown, X,
} from "lucide-react";
import {
  getWorkerDetails,
  getActiveClinicDetails,
  getOpenJobDetails,
  getPendingApplicationDetails,
  getRevenueDetails,
  getPremiumSubscriptionDetails,
  getMessageDetails,
  getReviewDetails,
  getCredentialDetails,
  getUnclaimedClinicDetails,
} from "@/lib/db/admin-kpi-actions";
import {
  OVERVIEW_PANEL_TITLES,
  closeOverviewTile,
  isOverviewTileActive,
  orderedActiveOverviewTiles,
  toggleOverviewTile,
  type OverviewTileId,
} from "@/lib/admin/overview-panels";
import { displayJobStatus, isExpiredOpenJob } from "@/lib/jobs/expiration";

type WorkerDetails = Awaited<ReturnType<typeof getWorkerDetails>>;
type ActiveClinicDetails = Awaited<ReturnType<typeof getActiveClinicDetails>>;
type OpenJobDetails = Awaited<ReturnType<typeof getOpenJobDetails>>;
type PendingApplicationDetails = Awaited<ReturnType<typeof getPendingApplicationDetails>>;
type RevenueDetails = Awaited<ReturnType<typeof getRevenueDetails>>;
type PremiumSubscriptionDetails = Awaited<ReturnType<typeof getPremiumSubscriptionDetails>>;
type MessageDetails = Awaited<ReturnType<typeof getMessageDetails>>;
type ReviewDetails = Awaited<ReturnType<typeof getReviewDetails>>;
type CredentialDetails = Awaited<ReturnType<typeof getCredentialDetails>>;
type UnclaimedClinicDetails = Awaited<ReturnType<typeof getUnclaimedClinicDetails>>;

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
  | { panel: "workers"; data: WorkerDetails }
  | { panel: "activeClinics"; data: ActiveClinicDetails }
  | { panel: "openJobs"; data: OpenJobDetails }
  | { panel: "pendingApps"; data: PendingApplicationDetails }
  | { panel: "totalRevenue"; data: RevenueDetails }
  | { panel: "premiumSubs"; data: PremiumSubscriptionDetails }
  | { panel: "messages"; data: MessageDetails }
  | { panel: "reviews"; data: ReviewDetails }
  | { panel: "credentials"; data: CredentialDetails }
  | { panel: "unclaimed"; data: UnclaimedClinicDetails };

export function KpiDetailPanels({ metrics }: { metrics: KpiMetrics }) {
  const [activeTiles, setActiveTiles] = useState<Set<OverviewTileId>>(() => new Set());
  const openTiles = orderedActiveOverviewTiles(activeTiles);

  function toggleTile(tile: OverviewTileId) {
    setActiveTiles((current) => toggleOverviewTile(current, tile));
  }

  function closeTile(tile: OverviewTileId) {
    setActiveTiles((current) => closeOverviewTile(current, tile));
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard icon={Users} value={metrics.totalWorkers} label="Dental Professionals" sub={metrics.recentWorkers > 0 ? `+${metrics.recentWorkers} this week` : undefined} active={isOverviewTileActive(activeTiles, "workers")} onClick={() => toggleTile("workers")} />
        <KpiCard icon={Building2} value={metrics.claimedClinics} label="Active Clinics" sub={metrics.recentClinics > 0 ? `+${metrics.recentClinics} this week` : undefined} active={isOverviewTileActive(activeTiles, "activeClinics")} onClick={() => toggleTile("activeClinics")} />
        <KpiCard icon={Briefcase} value={metrics.openJobs} label="Open Jobs" sub={`${metrics.totalJobs} total`} active={isOverviewTileActive(activeTiles, "openJobs")} onClick={() => toggleTile("openJobs")} />
        <KpiCard icon={FileText} value={metrics.pendingApplications} label="Pending Apps" sub={`${metrics.totalApplications} total`} active={isOverviewTileActive(activeTiles, "pendingApps")} onClick={() => toggleTile("pendingApps")} />
        <KpiCard icon={DollarSign} value={`$${(metrics.revenueTotal / 100).toFixed(0)}`} label="Total Revenue" sub={`$${(metrics.revenue30d / 100).toFixed(0)} last 30d`} active={isOverviewTileActive(activeTiles, "totalRevenue")} onClick={() => toggleTile("totalRevenue")} />
        <KpiCard icon={Crown} value={metrics.premiumSubscribers} label="Premium Subs" active={isOverviewTileActive(activeTiles, "premiumSubs")} onClick={() => toggleTile("premiumSubs")} />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <MiniKpi icon={MessageSquare} value={metrics.totalMessages} label="Messages" active={isOverviewTileActive(activeTiles, "messages")} onClick={() => toggleTile("messages")} />
        <MiniKpi icon={Star} value={metrics.totalReviews} label="Reviews" active={isOverviewTileActive(activeTiles, "reviews")} onClick={() => toggleTile("reviews")} />
        <MiniKpi icon={ShieldCheck} value={metrics.totalCredentials} label="Credentials" active={isOverviewTileActive(activeTiles, "credentials")} onClick={() => toggleTile("credentials")} />
        <MiniKpi icon={Building2} value={metrics.totalClinics - metrics.claimedClinics} label="Unclaimed" active={isOverviewTileActive(activeTiles, "unclaimed")} onClick={() => toggleTile("unclaimed")} />
      </div>

      {openTiles.length > 0 && (
        <div className="space-y-4">
          {openTiles.map((tile) => (
            <DetailPanel key={tile} panel={tile} onClose={() => closeTile(tile)} />
          ))}
        </div>
      )}
    </div>
  );
}

function tileKeyHandlers(onClick: () => void) {
  return {
    onClick,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onClick();
      }
    },
  };
}

function KpiCard({ icon: Icon, value, label, sub, active, onClick }: {
  icon: LucideIcon; value: string | number; label: string; sub?: string; active: boolean; onClick: () => void;
}) {
  return (
    <Card
      role="button"
      tabIndex={0}
      aria-pressed={active}
      aria-expanded={active}
      className={`cursor-pointer transition-all hover:shadow-md ${active ? "ring-2 ring-primary border-primary" : "hover:border-primary/40"}`}
      {...tileKeyHandlers(onClick)}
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
      role="button"
      tabIndex={0}
      aria-pressed={active}
      aria-expanded={active}
      className={`cursor-pointer transition-all hover:shadow-sm ${active ? "ring-2 ring-primary border-primary" : "hover:border-primary/40"}`}
      {...tileKeyHandlers(onClick)}
    >
      <CardContent className="p-3 flex items-center gap-3">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold">{value}</p>
          <p className="text-[10px] text-muted-foreground">{label}</p>
        </div>
        <ChevronDown className={`h-3 w-3 text-muted-foreground transition-transform ${active ? "rotate-180" : ""}`} />
      </CardContent>
    </Card>
  );
}

function DetailPanel({ panel, onClose }: { panel: OverviewTileId; onClose: () => void }) {
  const [state, setState] = useState<DetailState | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let next: DetailState;
      switch (panel) {
        case "workers":
          next = { panel, data: await getWorkerDetails() };
          break;
        case "activeClinics":
          next = { panel, data: await getActiveClinicDetails() };
          break;
        case "openJobs":
          next = { panel, data: await getOpenJobDetails() };
          break;
        case "pendingApps":
          next = { panel, data: await getPendingApplicationDetails() };
          break;
        case "totalRevenue":
          next = { panel, data: await getRevenueDetails() };
          break;
        case "premiumSubs":
          next = { panel, data: await getPremiumSubscriptionDetails() };
          break;
        case "messages":
          next = { panel, data: await getMessageDetails() };
          break;
        case "reviews":
          next = { panel, data: await getReviewDetails() };
          break;
        case "credentials":
          next = { panel, data: await getCredentialDetails() };
          break;
        case "unclaimed":
          next = { panel, data: await getUnclaimedClinicDetails() };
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

  return (
    <Card className="border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-base">{OVERVIEW_PANEL_TITLES[panel]}</CardTitle>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose} aria-label={`Close ${OVERVIEW_PANEL_TITLES[panel]} panel`}>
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
    case "workers":
      return <WorkersDetail data={detail.data} />;
    case "activeClinics":
      return <ActiveClinicsDetail data={detail.data} />;
    case "openJobs":
      return <OpenJobsDetail data={detail.data} />;
    case "pendingApps":
      return <PendingAppsDetail data={detail.data} />;
    case "totalRevenue":
      return <RevenueDetail data={detail.data} />;
    case "premiumSubs":
      return <PremiumSubsDetail data={detail.data} />;
    case "messages":
      return <MessagesDetail data={detail.data} />;
    case "reviews":
      return <ReviewsDetail data={detail.data} />;
    case "credentials":
      return <CredentialsDetail data={detail.data} />;
    case "unclaimed":
      return <UnclaimedDetail data={detail.data} />;
  }
}

function WorkersDetail({ data }: { data: WorkerDetails }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Dental Professionals ({data.totalWorkers})</p>
      <DetailScrollList className="max-h-64">
        {data.workers.map((w) => (
          <DetailRow key={w.id}>
            <span className="min-w-0 flex-1">{w.firstName} {w.lastName} <span className="text-muted-foreground">— {w.specialty}{w.location ? ` · ${w.location}` : ""}</span></span>
            <span className="shrink-0 text-muted-foreground">{new Date(w.createdAt).toLocaleDateString()}</span>
          </DetailRow>
        ))}
        {data.workers.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No dental professionals yet.</p>}
      </DetailScrollList>
    </div>
  );
}

function ActiveClinicsDetail({ data }: { data: ActiveClinicDetails }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Active Clinics ({data.totalClinics})</p>
      <DetailScrollList className="max-h-64">
        {data.clinics.map((c) => (
          <DetailRow key={c.id}>
            <span className="min-w-0 flex-1">{c.name} {c.premiumTier && <Badge variant="default" className="text-[8px] ml-1">Premium</Badge>}</span>
            <span className="shrink-0 text-muted-foreground">{c.location || new Date(c.createdAt).toLocaleDateString()}</span>
          </DetailRow>
        ))}
        {data.clinics.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No active clinics yet.</p>}
      </DetailScrollList>
    </div>
  );
}

function OpenJobsDetail({ data }: { data: OpenJobDetails }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Open Jobs ({data.total})</p>
      <DetailScrollList className="max-h-64">
        {data.jobs.map((j) => (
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
        {data.jobs.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No open jobs.</p>}
      </DetailScrollList>
    </div>
  );
}

function PendingAppsDetail({ data }: { data: PendingApplicationDetails }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Pending Applications ({data.total})</p>
      <DetailScrollList className="max-h-64">
        {data.applications.map((a) => (
          <DetailRow key={a.id}>
            <div className="min-w-0 flex-1">
              <span className="font-medium">{a.worker.firstName} {a.worker.lastName}</span>
              <span className="text-muted-foreground"> → {a.job.title} at {a.job.clinic.name}</span>
            </div>
            <Badge variant="outline" className="shrink-0 text-[8px]">{a.status}</Badge>
          </DetailRow>
        ))}
        {data.applications.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No pending applications.</p>}
      </DetailScrollList>
    </div>
  );
}

function RevenueDetail({ data }: { data: RevenueDetails }) {
  return (
    <div className="space-y-4">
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

      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Payments</p>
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

function PremiumSubsDetail({ data }: { data: PremiumSubscriptionDetails }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          Premium clinics ({data.totalClinics})
        </p>
        <DetailScrollList className="max-h-48">
          {data.clinics.map((clinic) => {
            const trialActive = clinic.premiumTrialEndsAt && new Date(clinic.premiumTrialEndsAt) > new Date();
            return (
              <DetailRow key={clinic.id}>
                <span className="min-w-0 flex-1">
                  {clinic.name}
                  <span className="text-muted-foreground"> — {clinic.location || clinic.email || "No location"}</span>
                </span>
                <Badge variant={clinic.premiumTier ? "default" : "outline"} className="shrink-0 text-[8px]">
                  {clinic.premiumTier ? "Premium" : trialActive ? "Trial" : "Premium"}
                </Badge>
              </DetailRow>
            );
          })}
          {data.clinics.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No premium clinics yet.</p>}
        </DetailScrollList>
      </div>

      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          Active Stripe subscriptions ({data.totalSubscriptions})
        </p>
        <DetailScrollList className="max-h-48">
          {data.subscriptions.map((sub) => (
            <DetailRow key={sub.id}>
              <span className="min-w-0 flex-1">
                {sub.email || sub.customerId || sub.id}
                {sub.cancelAtPeriodEnd && <span className="text-muted-foreground"> · cancels at period end</span>}
              </span>
              <span className="shrink-0 text-muted-foreground">
                {sub.status}{sub.currentPeriodEnd ? ` · renews ${sub.currentPeriodEnd}` : ""}
              </span>
            </DetailRow>
          ))}
          {data.subscriptions.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No active Stripe subscriptions.</p>}
        </DetailScrollList>
      </div>
    </div>
  );
}

function MessagesDetail({ data }: { data: MessageDetails }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Recent Messages</p>
      <DetailScrollList className="max-h-64">
        {data.messages.map((m) => (
          <DetailRow key={m.id}>
            <div className="truncate min-w-0 flex-1">
              <span className="font-medium">{m.senderName}</span>
              <span className="text-muted-foreground">: {m.content.slice(0, 80)}{m.content.length > 80 ? "..." : ""}</span>
            </div>
            <span className="text-[10px] text-muted-foreground shrink-0">{new Date(m.createdAt).toLocaleDateString()}</span>
          </DetailRow>
        ))}
        {data.messages.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No messages yet.</p>}
      </DetailScrollList>
    </div>
  );
}

function ReviewsDetail({ data }: { data: ReviewDetails }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Recent Reviews</p>
      <DetailScrollList className="max-h-64">
        {data.reviews.map((r) => (
          <DetailRow key={r.id}>
            <div className="truncate min-w-0 flex-1">
              <span className="font-medium">{r.fromName}</span>
              <span className="text-muted-foreground"> ({r.rating}★{r.isPrivate ? " 🔒" : ""}): {r.comment.slice(0, 70)}{r.comment.length > 70 ? "..." : ""}</span>
            </div>
            <span className="text-[10px] text-muted-foreground shrink-0">{r.date}</span>
          </DetailRow>
        ))}
        {data.reviews.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No reviews yet.</p>}
      </DetailScrollList>
    </div>
  );
}

function CredentialsDetail({ data }: { data: CredentialDetails }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
        Credentials ({data.verifiedCredentials} verified of {data.totalCredentials})
      </p>
      <DetailScrollList className="max-h-64">
        {data.credentials.map((cred) => (
          <DetailRow key={cred.id}>
            <div className="min-w-0 flex-1">
              <span className="font-medium">{cred.worker.firstName} {cred.worker.lastName}</span>
              <span className="text-muted-foreground"> — {cred.name}</span>
              <span className="text-muted-foreground"> · {cred.type.replace(/_/g, " ")}</span>
              {cred.worker.specialty && (
                <span className="text-muted-foreground"> · {cred.worker.specialty}</span>
              )}
            </div>
            <Badge variant={cred.verified ? "default" : "outline"} className="shrink-0 text-[8px]">
              {cred.verified ? "Verified" : "Pending"}
            </Badge>
          </DetailRow>
        ))}
        {data.credentials.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No credentials yet.</p>}
      </DetailScrollList>
    </div>
  );
}

function UnclaimedDetail({ data }: { data: UnclaimedClinicDetails }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return data.clinics;
    return data.clinics.filter((clinic) =>
      [clinic.name, clinic.location, clinic.address, clinic.email, clinic.phone]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(needle)),
    );
  }, [data.clinics, query]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          Unclaimed clinics ({data.totalUnclaimed})
        </p>
        <Link href="/admin/clinics" className="text-xs text-primary hover:underline">
          Open clinics table
        </Link>
      </div>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search unclaimed offices by name, location, or contact"
        aria-label="Search unclaimed offices"
      />
      <DetailScrollList className="max-h-64">
        {filtered.map((clinic) => (
          <DetailRow key={clinic.id}>
            <div className="min-w-0 flex-1">
              <span className="font-medium">{clinic.name}</span>
              <span className="text-muted-foreground"> — {clinic.location || clinic.address || "No location"}</span>
            </div>
            <span className="shrink-0 text-[10px] text-muted-foreground">
              {clinic.phone || clinic.email || "Unclaimed"}
            </span>
          </DetailRow>
        ))}
        {filtered.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-2">
            {data.clinics.length === 0 ? "No unclaimed clinics." : "No unclaimed clinics match that search."}
          </p>
        )}
      </DetailScrollList>
    </div>
  );
}
