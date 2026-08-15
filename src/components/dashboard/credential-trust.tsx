"use client";

import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type CredentialSummaryInput = {
  verified: boolean;
  expiresAt: Date | string | null;
  fileUrl?: string | null;
  type?: string;
  name?: string;
};

export function daysUntilExpiry(date: Date | string | null | undefined): number | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export function ExpiryBadge({
  expiresAt,
  className,
}: {
  expiresAt: Date | string | null;
  className?: string;
}) {
  const days = daysUntilExpiry(expiresAt);
  if (days === null) return null;
  if (days < 0) {
    return (
      <Badge variant="destructive" className={cn("text-[10px]", className)}>
        <AlertTriangle className="mr-0.5 h-2.5 w-2.5" />
        Expired
      </Badge>
    );
  }
  if (days <= 30) {
    return (
      <Badge variant="destructive" className={cn("text-[10px]", className)}>
        <Clock className="mr-0.5 h-2.5 w-2.5" />
        Expires in {days}d
      </Badge>
    );
  }
  if (days <= 90) {
    return (
      <Badge variant="outline" className={cn("text-[10px] text-amber-700 border-amber-300", className)}>
        <Clock className="mr-0.5 h-2.5 w-2.5" />
        {days}d left
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className={cn("text-[10px] text-emerald-700 border-emerald-300", className)}>
      <CheckCircle2 className="mr-0.5 h-2.5 w-2.5" />
      Valid
    </Badge>
  );
}

export function VerifiedBadge({
  verified,
  className,
}: {
  verified: boolean;
  className?: string;
}) {
  if (verified) {
    return (
      <Badge className={cn("text-[10px] bg-emerald-600 hover:bg-emerald-600", className)}>
        <ShieldCheck className="mr-0.5 h-2.5 w-2.5" />
        Verified
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className={cn("text-[10px] text-muted-foreground", className)}>
      Pending review
    </Badge>
  );
}

/**
 * Compact summary for clinics reviewing applicants / worker cards.
 */
export function CredentialTrustSummary({
  credentials,
  className,
}: {
  credentials: CredentialSummaryInput[];
  className?: string;
}) {
  if (!credentials || credentials.length === 0) {
    return (
      <p className={cn("flex items-center gap-1 text-[11px] text-amber-700", className)}>
        <FileWarning className="h-3 w-3" />
        No credentials on file
      </p>
    );
  }

  const verified = credentials.filter((c) => c.verified).length;
  const withFile = credentials.filter((c) => c.fileUrl).length;
  const expiring = credentials.filter((c) => {
    const d = daysUntilExpiry(c.expiresAt);
    return d !== null && d <= 30;
  }).length;
  const expired = credentials.filter((c) => {
    const d = daysUntilExpiry(c.expiresAt);
    return d !== null && d < 0;
  }).length;

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground">
        <ShieldCheck className="h-3 w-3 text-primary" />
        {credentials.length} credential{credentials.length !== 1 ? "s" : ""}
      </span>
      {verified > 0 ? (
        <Badge className="text-[9px] h-5 bg-emerald-600 hover:bg-emerald-600">
          {verified} verified
        </Badge>
      ) : (
        <Badge variant="outline" className="text-[9px] h-5">
          Unverified
        </Badge>
      )}
      {withFile > 0 && (
        <Badge variant="secondary" className="text-[9px] h-5">
          {withFile} doc{withFile !== 1 ? "s" : ""}
        </Badge>
      )}
      {expired > 0 && (
        <Badge variant="destructive" className="text-[9px] h-5">
          {expired} expired
        </Badge>
      )}
      {expiring > 0 && expired === 0 && (
        <Badge variant="outline" className="text-[9px] h-5 text-amber-700 border-amber-300">
          {expiring} expiring soon
        </Badge>
      )}
    </div>
  );
}

/** Banner when applying with missing or expiring credentials. */
export function ApplyCredentialWarning({
  credentials,
}: {
  credentials: CredentialSummaryInput[];
}) {
  const expired = credentials.filter((c) => {
    const d = daysUntilExpiry(c.expiresAt);
    return d !== null && d < 0;
  });
  const expiring = credentials.filter((c) => {
    const d = daysUntilExpiry(c.expiresAt);
    return d !== null && d >= 0 && d <= 30;
  });

  if (credentials.length === 0) {
    return (
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900">
        <p className="font-medium">No credentials on your profile</p>
        <p className="mt-0.5 text-amber-800/90">
          Clinics prefer applicants with licenses uploaded. You can still apply — add credentials from your dashboard when you can.
        </p>
      </div>
    );
  }

  if (expired.length === 0 && expiring.length === 0) return null;

  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900">
      {expired.length > 0 && (
        <p className="font-medium">
          {expired.length} credential{expired.length !== 1 ? "s" : ""} expired — update before your shift if accepted.
        </p>
      )}
      {expiring.length > 0 && (
        <p className={cn("font-medium", expired.length > 0 && "mt-1")}>
          {expiring.length} credential{expiring.length !== 1 ? "s" : ""} expiring within 30 days.
        </p>
      )}
    </div>
  );
}
