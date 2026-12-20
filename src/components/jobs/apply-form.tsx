"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  X,
  Building2,
  CalendarDays,
  Clock,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import { applyToJob } from "@/lib/db/actions";
import { getWorkerCredentials } from "@/lib/db/credential-actions";
import { getPublicFeatureFlags } from "@/lib/feature-flags/actions";
import { ApplyCredentialWarning } from "@/components/dashboard/credential-trust";
import { cn } from "@/lib/utils";

interface ApplyFormProps {
  jobId: string;
  jobTitle: string;
  clinicName: string;
  clinicLocation: string;
  dates: string;
  hours: string;
  rate: string;
  type: string;
  workerId: string;
  onClose: () => void;
  onApplied: () => void;
}

export function ApplyForm({
  jobId,
  jobTitle,
  clinicName,
  clinicLocation,
  dates,
  hours,
  rate,
  type,
  workerId,
  onClose,
  onApplied,
}: ApplyFormProps) {
  const [coverNote, setCoverNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [credentials, setCredentials] = useState<
    { verified: boolean; expiresAt: Date | null; fileUrl: string | null }[]
  >([]);
  const [credentialsEnabled, setCredentialsEnabled] = useState(true);

  useEffect(() => {
    getPublicFeatureFlags()
      .then((flags) => setCredentialsEnabled(flags.credentials))
      .catch(() => setCredentialsEnabled(true));
    getWorkerCredentials(workerId)
      .then((creds) =>
        setCredentials(
          (creds || []).map((c) => ({
            verified: c.verified,
            expiresAt: c.expiresAt,
            fileUrl: c.fileUrl,
          })),
        ),
      )
      .catch(() => setCredentials([]));
  }, [workerId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (coverNote.trim().length < 10) {
      const msg =
        "Please write a short note about why you're a good fit (at least 10 characters).";
      setFieldError(msg);
      setError(msg);
      return;
    }
    if (coverNote.trim().length > 2000) {
      const msg = "Cover note must be under 2,000 characters.";
      setFieldError(msg);
      setError(msg);
      return;
    }

    setSaving(true);
    setError("");
    setFieldError("");

    try {
      const result = await applyToJob({
        jobId,
        workerId,
        coverNote: coverNote.trim(),
      });

      if (!result.success) {
        const msg = result.error || "Failed to submit application.";
        setError(msg);
        toast.error(msg);
        setSaving(false);
        return;
      }

      setSaved(true);
      toast.success("Application submitted", {
        description: `${clinicName} will review and get back to you.`,
      });
      setTimeout(onApplied, 2000);
    } catch {
      setError("Something went wrong. Please try again.");
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (saved) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
          <h3 className="mt-4 text-lg font-semibold">Application Submitted!</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {clinicName} will review your application and get back to you.
            You can track your application status in your dashboard.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-lg">Apply for Position</CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg bg-muted p-4 mb-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{jobTitle}</h3>
            <Badge variant="secondary">{type}</Badge>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Building2 className="h-3 w-3" />
              {clinicName}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {clinicLocation}
            </span>
            <span className="flex items-center gap-1">
              <CalendarDays className="h-3 w-3" />
              {dates}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {hours}
            </span>
          </div>
          <p className="mt-2 text-sm font-bold text-primary">{rate}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {credentialsEnabled ? <ApplyCredentialWarning credentials={credentials} /> : null}

          {error && (
            <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="coverNote">
              Why are you a good fit? <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="coverNote"
              value={coverNote}
              onChange={(e) => {
                setCoverNote(e.target.value);
                if (fieldError) setFieldError("");
              }}
              rows={4}
              aria-invalid={!!fieldError}
              className={cn(fieldError && "border-destructive")}
              placeholder="Tell the clinic about your relevant experience, availability, and why you'd be great for this position..."
              required
              minLength={10}
              maxLength={2000}
            />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>
                {fieldError ||
                  "A good note helps you stand out. Mention experience and availability."}
              </span>
              <span>{coverNote.trim().length}/2000</span>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? "Submitting..." : "Submit Application"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
