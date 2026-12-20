"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { shouldRedirectDashboardToSignIn } from "@/lib/auth/sign-in-redirect";
import { WorkerDashboard } from "@/components/dashboard/worker-dashboard";
import { ClinicDashboard } from "@/components/dashboard/clinic-dashboard";
import { GoogleProfileSetup } from "@/components/auth/google-profile-setup";
import { getWorkerDashboardData, getClinicDashboardData } from "@/lib/db/actions";

function WorkerDashboardSuspense({
  data,
  onRefresh,
}: {
  data: Awaited<ReturnType<typeof getWorkerDashboardData>>;
  onRefresh: () => void;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <WorkerDashboard data={data} onRefresh={onRefresh} />
    </Suspense>
  );
}

type WorkerData = Awaited<ReturnType<typeof getWorkerDashboardData>>;
type ClinicData = Awaited<ReturnType<typeof getClinicDashboardData>>;

function LoadingSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-64 rounded bg-muted" />
        <div className="h-4 w-96 rounded bg-muted" />
        <div className="mt-8 grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-lg bg-muted" />
          ))}
        </div>
        <div className="h-64 rounded-lg bg-muted" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, isLoading, needsProfile, pendingAuthUser, refreshSession } = useAuth();
  const router = useRouter();
  const [workerData, setWorkerData] = useState<WorkerData | null>(null);
  const [clinicData, setClinicData] = useState<ClinicData | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const sessionRefreshAttempted = useRef(false);
  const fetchKey = user && user.role !== "admin" ? `${user.role}:${user.id}` : null;

  useEffect(() => {
    if (!isLoading && user?.role === "admin") {
      router.replace("/admin");
      return;
    }
    if (!isLoading && !user && !needsProfile && !sessionRefreshAttempted.current) {
      sessionRefreshAttempted.current = true;
      void refreshSession();
      return;
    }
    if (
      shouldRedirectDashboardToSignIn({
        isLoading,
        user,
        needsProfile,
        sessionRefreshAttempted: sessionRefreshAttempted.current,
      })
    ) {
      router.replace("/sign-in");
    }
  }, [isLoading, user, needsProfile, refreshSession, router]);

  useEffect(() => {
    if (!user || user.role === "admin") return;

    let cancelled = false;
    const key = `${user.role}:${user.id}`;
    const finish = () => {
      if (cancelled) return;
      setLoadedKey(key);
      setDataLoading(false);
    };

    if (user.role === "worker") {
      getWorkerDashboardData(user.id).then((data) => {
        if (cancelled) return;
        setWorkerData(data);
        finish();
      });
    } else {
      getClinicDashboardData(user.id).then((data) => {
        if (cancelled) return;
        setClinicData(data);
        finish();
      });
    }

    return () => {
      cancelled = true;
    };
  }, [user]);

  // New Google user needs to complete profile setup
  if (needsProfile && pendingAuthUser) {
    return <GoogleProfileSetup authUser={pendingAuthUser} />;
  }

  const awaitingDashboard =
    dataLoading || user?.role === "admin" || (fetchKey !== null && loadedKey !== fetchKey);

  if (isLoading || awaitingDashboard || !user) {
    if (!isLoading && !user) return null;
    return <LoadingSkeleton />;
  }

  function refreshData() {
    if (!user) return;
    setDataLoading(true);
    if (user.role === "worker") {
      getWorkerDashboardData(user.id).then((data) => {
        setWorkerData(data);
        setDataLoading(false);
      });
    } else {
      getClinicDashboardData(user.id).then((data) => {
        setClinicData(data);
        setDataLoading(false);
      });
    }
  }

  if (user.role === "worker" && workerData?.worker) {
    return <WorkerDashboardSuspense data={workerData} onRefresh={refreshData} />;
  }

  if (user.role === "clinic" && clinicData?.clinic) {
    return (
      <Suspense fallback={<LoadingSkeleton />}>
        <ClinicDashboard data={clinicData} onRefresh={refreshData} />
      </Suspense>
    );
  }

  return <LoadingSkeleton />;
}
