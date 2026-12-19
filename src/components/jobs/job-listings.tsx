"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MapPin, Clock, CalendarDays, Building2, CheckCircle2, Filter, X, Star, Search } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { ApplyForm } from "./apply-form";
import { formatRelativePostedTime } from "@/lib/jobs/posted-time";

const SPECIALTIES = ["All", "Hygienist", "Assistant", "Dentist"] as const;
type SpecialtyFilter = (typeof SPECIALTIES)[number];
type DateWindow = "any" | "week" | "twoWeeks";

interface JobData {
  id: string;
  title: string;
  type: string;
  dates: string;
  startDate?: string;
  hours: string;
  rate: string;
  description: string;
  posted?: string;
  createdAt?: string;
  clinic: {
    name: string;
    location: string;
    rating?: number;
    reviewCount?: number;
  };
}

interface ApplicationData {
  jobId: string;
}

function relativeStartLabel(startDateIso?: string): string | null {
  if (!startDateIso) return null;
  const start = new Date(startDateIso);
  if (Number.isNaN(start.getTime())) return null;

  const now = new Date();
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((startDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return "In progress";
  if (diffDays === 0) return "Starts today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays <= 7) return `In ${diffDays} days`;
  if (diffDays <= 30) {
    const weeks = Math.ceil(diffDays / 7);
    return `In ${weeks} week${weeks !== 1 ? "s" : ""}`;
  }
  return null;
}

function isNewPosting(createdAt?: string): boolean {
  if (!createdAt) return false;
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return false;
  return Date.now() - created.getTime() < 48 * 60 * 60 * 1000;
}

export function JobListings({
  jobs,
  workerApplications,
  workerSpecialty,
  highlightedJobId,
}: {
  jobs: JobData[];
  workerApplications: ApplicationData[];
  workerSpecialty: string | null;
  highlightedJobId?: string | null;
}) {
  const { user } = useAuth();
  const [applyingTo, setApplyingTo] = useState<string | null>(null);
  const [appliedJobs, setAppliedJobs] = useState<Set<string>>(
    new Set(workerApplications.map((a) => a.jobId)),
  );
  const [specialty, setSpecialty] = useState<SpecialtyFilter>(
    workerSpecialty && SPECIALTIES.includes(workerSpecialty as SpecialtyFilter)
      ? (workerSpecialty as SpecialtyFilter)
      : "All",
  );
  const [query, setQuery] = useState("");
  const [dateWindow, setDateWindow] = useState<DateWindow>("any");

  const isWorker = user?.role === "worker";
  const isClinic = user?.role === "clinic";

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    return jobs.filter((job) => {
      if (specialty !== "All" && job.type !== specialty) return false;

      if (dateWindow !== "any" && job.startDate) {
        const start = new Date(job.startDate);
        if (!Number.isNaN(start.getTime())) {
          const diffDays = Math.round(
            (new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() -
              startOfToday.getTime()) /
              (1000 * 60 * 60 * 24),
          );
          if (dateWindow === "week" && (diffDays < 0 || diffDays > 7)) return false;
          if (dateWindow === "twoWeeks" && (diffDays < 0 || diffDays > 14)) return false;
        }
      }

      if (q) {
        const haystack = [
          job.title,
          job.type,
          job.description,
          job.clinic.name,
          job.clinic.location,
          job.rate,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [jobs, specialty, query, dateWindow]);

  const filtersActive = specialty !== "All" || query.trim() !== "" || dateWindow !== "any";

  function clearFilters() {
    setSpecialty("All");
    setQuery("");
    setDateWindow("any");
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-lg border bg-muted/30 p-3 sm:p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clinic, city, title…"
            className="pl-9 bg-background"
            aria-label="Search jobs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          {SPECIALTIES.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={specialty === s ? "default" : "outline"}
              className="h-7 text-xs"
              onClick={() => setSpecialty(s)}
            >
              {s === "All" ? "All roles" : s}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "any", label: "Any start" },
              { id: "week", label: "Starts within 7 days" },
              { id: "twoWeeks", label: "Starts within 14 days" },
            ] as const
          ).map((opt) => (
            <Button
              key={opt.id}
              size="sm"
              variant={dateWindow === opt.id ? "default" : "outline"}
              className="h-7 text-xs"
              onClick={() => setDateWindow(opt.id)}
            >
              {opt.label}
            </Button>
          ))}
          {filtersActive && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={clearFilters}>
              <X className="h-3 w-3 mr-1" />
              Clear filters
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Showing <strong className="text-foreground">{filteredJobs.length}</strong> of {jobs.length}{" "}
          position{jobs.length !== 1 ? "s" : ""}
          {isWorker && workerSpecialty && specialty === workerSpecialty
            ? ` · filtered to your specialty`
            : null}
        </p>
      </div>

      {filteredJobs.map((job) => {
        const alreadyApplied = appliedJobs.has(job.id);
        const when = relativeStartLabel(job.startDate);
        const isNew = isNewPosting(job.createdAt);

        if (applyingTo === job.id && user && isWorker) {
          return (
            <ApplyForm
              key={job.id}
              jobId={job.id}
              jobTitle={job.title}
              clinicName={job.clinic.name}
              clinicLocation={job.clinic.location}
              dates={job.dates}
              hours={job.hours}
              rate={job.rate}
              type={job.type}
              workerId={user.id}
              onClose={() => setApplyingTo(null)}
              onApplied={() => {
                setApplyingTo(null);
                setAppliedJobs((prev) => new Set(prev).add(job.id));
              }}
            />
          );
        }

        return (
          <Card
            key={job.id}
            id={`job-${job.id}`}
            className={`hover:shadow-md transition-all ${highlightedJobId === job.id ? "ring-2 ring-primary shadow-lg" : ""}`}
          >
            <CardContent className="p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{job.title}</h2>
                    <Badge variant="secondary">{job.type}</Badge>
                    {when && (
                      <Badge variant="outline" className="text-[10px] border-primary/30 text-primary">
                        {when}
                      </Badge>
                    )}
                    {isNew && (
                      <Badge className="text-[10px]">New</Badge>
                    )}
                    {isWorker && workerSpecialty && job.type !== workerSpecialty && (
                      <Badge variant="outline" className="text-[10px]">
                        Other specialty
                      </Badge>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Building2 className="h-4 w-4" />
                      {job.clinic.name}
                    </span>
                    {typeof job.clinic.rating === "number" && job.clinic.reviewCount !== undefined && job.clinic.reviewCount > 0 && (
                      <span className="flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 fill-primary text-primary" />
                        {job.clinic.rating} ({job.clinic.reviewCount})
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <MapPin className="h-4 w-4" />
                      {job.clinic.location}
                    </span>
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-4 w-4" />
                      {job.dates}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-4 w-4" />
                      {job.hours}
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">{job.description}</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <span className="text-lg font-bold text-primary">{job.rate}</span>
                  <span className="text-xs text-muted-foreground">
                    {job.createdAt ? formatRelativePostedTime(job.createdAt) : ""}
                  </span>
                  {alreadyApplied ? (
                    <Badge variant="outline" className="mt-2 text-xs">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Applied
                    </Badge>
                  ) : isWorker ? (
                    <Button size="sm" className="mt-2" onClick={() => setApplyingTo(job.id)}>
                      Apply Now
                    </Button>
                  ) : isClinic ? null : (
                    <Link
                      href="/sign-in"
                      className={cn(buttonVariants({ size: "sm" }), "mt-2")}
                    >
                      Sign In to Apply
                    </Link>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}

      {filteredJobs.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="font-medium">No positions match your filters.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try another specialty, city, or start window — new shifts post often.
            </p>
            {filtersActive && (
              <Button variant="default" size="sm" className="mt-4" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
