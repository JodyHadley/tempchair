"use client";

import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  countAdminEmailRecipients,
  sendAdminTestEmail,
  sendAdminWorkerEmail,
} from "@/lib/email/admin-email-actions";
import { PREVIEW_UNSUBSCRIBE_TOKEN } from "@/lib/email/constants";
import { buildPromotionalEmail } from "@/lib/email/template";

type Audience = "marketing" | "job_alerts";
type Specialty = "All" | "Hygienist" | "Assistant" | "Dentist";
type Kind = "promotion" | "job_spotlight";
type TargetGroup = "professionals" | "clinics" | "both";

function targetLabel(target: TargetGroup): string {
  if (target === "clinics") return "Claimed Dental Clinics";
  if (target === "both") return "Both";
  return "Dental Professionals";
}

function recipientNoun(target: TargetGroup, count: number): string {
  if (target === "clinics") return count === 1 ? "claimed dental clinic" : "claimed dental clinics";
  if (target === "both") return count === 1 ? "recipient" : "recipients";
  return count === 1 ? "dental professional" : "dental professionals";
}

export function AdminEmailComposer({
  fromAddress,
  physicalAddress,
  siteUrl,
}: {
  fromAddress: string;
  physicalAddress: string;
  siteUrl: string;
}) {
  const [target, setTarget] = useState<TargetGroup>("professionals");
  const [audience, setAudience] = useState<Audience>("marketing");
  const [specialty, setSpecialty] = useState<Specialty>("All");
  const [location, setLocation] = useState("");
  const [kind, setKind] = useState<Kind>("promotion");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [countError, setCountError] = useState("");
  const [counting, setCounting] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [testing, setTesting] = useState(false);

  const clinicsOnly = target === "clinics";
  const effectiveAudience: Audience = clinicsOnly ? "marketing" : audience;
  const effectiveSpecialty: Specialty = clinicsOnly ? "All" : specialty;

  useEffect(() => {
    let cancelled = false;
    const handle = setTimeout(() => {
      setCounting(true);
      countAdminEmailRecipients({
        target,
        audience: effectiveAudience,
        specialty: effectiveSpecialty,
        location,
      }).then((result) => {
        if (cancelled) return;
        if (result.success) {
          setCount(result.count);
          setCountError("");
        } else {
          setCount(null);
          setCountError(result.error);
        }
        setCounting(false);
      }).catch(() => {
        if (cancelled) return;
        setCount(null);
        setCountError("Could not count recipients.");
        setCounting(false);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [target, effectiveAudience, effectiveSpecialty, location]);

  const draft = {
    target,
    audience: effectiveAudience,
    specialty: effectiveSpecialty,
    location,
    kind,
    subject: subject.trim(),
    message: message.trim(),
  };
  const canCompose = draft.subject.length > 0 && draft.message.length > 0;
  const preview = buildPromotionalEmail({
    siteUrl,
    physicalAddress,
    token: PREVIEW_UNSUBSCRIBE_TOKEN,
    scope: effectiveAudience,
    firstName: "Alex",
    subject: draft.subject || "Subject preview",
    message: draft.message || "Your message will appear here.",
    kind,
  });
  const addressPending = physicalAddress.includes("Virtual Business Address Pending");

  async function sendTest() {
    setTesting(true);
    try {
      const result = await sendAdminTestEmail(draft);
      if (result.success) toast.success("Test email sent to your signed-in email");
      else toast.error(result.error);
    } catch {
      toast.error("Could not send the test email");
    } finally {
      setTesting(false);
    }
  }

  return (
    <Card id="email-workers">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Mail className="h-4 w-4" />
          Email Composer
        </CardTitle>
        <CardDescription>
          Send a site promotion or job spotlight to opted-in dental professionals, claimed dental clinics, or both. Unclaimed directory listings, test accounts, unsubscribed recipients, and suppressed addresses are left out.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="email-target">Target group</Label>
                <Select
                  value={target}
                  onValueChange={(value) => {
                    if (!value) return;
                    const next = value as TargetGroup;
                    setTarget(next);
                    if (next === "clinics") setAudience("marketing");
                  }}
                >
                  <SelectTrigger id="email-target" className="min-h-11 w-full">
                    <span>{targetLabel(target)}</span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="professionals">Dental Professionals</SelectItem>
                    <SelectItem value="clinics">Claimed Dental Clinics</SelectItem>
                    <SelectItem value="both">Both</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email-audience">Audience</Label>
                <Select
                  value={effectiveAudience}
                  onValueChange={(value) => value && setAudience(value as Audience)}
                  disabled={clinicsOnly}
                >
                  <SelectTrigger id="email-audience" className="min-h-11 w-full">
                    <span>{effectiveAudience === "marketing" ? "Promotions & news" : "Job-match alerts"}</span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="marketing">Promotions &amp; news</SelectItem>
                    {clinicsOnly ? null : <SelectItem value="job_alerts">Job-match alerts</SelectItem>}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {clinicsOnly ? null : (
                <div className="space-y-2">
                  <Label htmlFor="email-specialty">Specialty</Label>
                  <Select value={specialty} onValueChange={(value) => value && setSpecialty(value as Specialty)}>
                    <SelectTrigger id="email-specialty" className="min-h-11 w-full">
                      <span>{specialty === "All" ? "All specialties" : specialty}</span>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All">All specialties</SelectItem>
                      <SelectItem value="Hygienist">Hygienist</SelectItem>
                      <SelectItem value="Assistant">Assistant</SelectItem>
                      <SelectItem value="Dentist">Dentist</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email-location">Location filter (optional)</Label>
                <input
                  id="email-location"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="Boise, ID"
                  maxLength={120}
                  className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                <p className="text-xs text-muted-foreground">
                  A city matches that city. A state name or code matches the state. Recipients who left location blank are included.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-kind">Email type</Label>
              <Select value={kind} onValueChange={(value) => value && setKind(value as Kind)}>
                <SelectTrigger id="email-kind" className="min-h-11 w-full">
                  <span>{kind === "job_spotlight" ? "Job spotlight" : "Site promotion"}</span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="promotion">Site promotion</SelectItem>
                  <SelectItem value="job_spotlight">Job spotlight</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-subject">Subject</Label>
              <input
                id="email-subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="This week on TempChair"
                maxLength={200}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-message">Message</Label>
              <Textarea
                id="email-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Write the email in plain text. Each recipient gets their own unsubscribe link."
                className="min-h-32"
                maxLength={8000}
              />
            </div>
            <div className="rounded-md border px-3 py-2 text-sm">
              <p className="font-medium">
                {counting ? "Counting recipients…" : countError ? "Recipient count unavailable" : `${count ?? 0} ${recipientNoun(target, count ?? 0)} will receive this`}
              </p>
              {countError ? <p className="mt-1 text-xs text-destructive">{countError}</p> : null}
              <p className="mt-2 text-xs text-muted-foreground">From: {fromAddress}</p>
              <p className={`mt-1 text-xs ${addressPending ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
                Mailing address: {physicalAddress}
              </p>
              {addressPending ? (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                  Set EMAIL_PHYSICAL_ADDRESS before sending real promotions.
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={!canCompose || testing || sending} onClick={() => void sendTest()}>
                {testing ? "Sending test…" : "Send test to myself"}
              </Button>
              <Button
                type="button"
                disabled={!canCompose || counting || count === 0 || sending}
                onClick={() => setConfirmOpen(true)}
              >
                Review and send
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Preview</p>
            <p className="text-xs text-muted-foreground">Subject: {preview.subject}</p>
            <div
              className="h-[480px] overflow-auto rounded-lg border bg-white p-4 text-black"
              dangerouslySetInnerHTML={{ __html: preview.html }}
            />
          </div>
        </div>
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={(open) => !sending && setConfirmOpen(open)}
          title="Send this email?"
          description={`Send “${draft.subject}” to ${count ?? 0} ${recipientNoun(target, count ?? 0)} in ${targetLabel(target)} who opted in to ${effectiveAudience === "marketing" ? "promotions" : "job-match alerts"}${!clinicsOnly && specialty !== "All" ? ` (${specialty})` : ""}${location.trim() ? ` near ${location.trim()}` : ""}. The recipient list is checked again when you confirm.`}
          confirmLabel="Send email"
          loading={sending}
          onConfirm={async () => {
            setSending(true);
            try {
              const result = await sendAdminWorkerEmail({ ...draft, confirm: true });
              if (result.success) {
                const failed = result.failed > 0 ? ` ${result.failed} could not be sent.` : "";
                toast.success(`Sent to ${result.sent} ${recipientNoun(target, result.sent)}.${failed}`);
                setConfirmOpen(false);
              } else {
                toast.error(result.error);
              }
            } catch {
              toast.error("Could not send the email");
            } finally {
              setSending(false);
            }
          }}
        />
      </CardContent>
    </Card>
  );
}
