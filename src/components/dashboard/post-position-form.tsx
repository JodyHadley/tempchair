"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { CheckCircle2, X, CalendarDays, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { createJobPosting } from "@/lib/db/actions";
import { createPostingCheckout } from "@/lib/stripe/actions";
import { cn } from "@/lib/utils";

export function PostPositionForm({
  clinicId,
  isPremium,
  onClose,
  onPosted,
}: {
  clinicId: string;
  isPremium: boolean;
  onClose: () => void;
  onPosted: () => void;
}) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState("Hygienist");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [hours, setHours] = useState("");
  const [rate, setRate] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [now] = useState(() => Date.now());

  function getDaysInfo() {
    if (!startDate || !endDate) return null;
    const end = new Date(endDate);
    const thirtyDays = new Date(now);
    thirtyDays.setDate(thirtyDays.getDate() + 30);
    const expiresAt = end < thirtyDays ? end : thirtyDays;
    const daysLeft = Math.ceil((expiresAt.getTime() - now) / (1000 * 60 * 60 * 24));
    return daysLeft;
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!title.trim() || title.trim().length < 3) {
      next.title = "Title must be at least 3 characters.";
    }
    if (!startDate) next.startDate = "Start date is required.";
    if (!endDate) next.endDate = "End date is required.";
    if (startDate && endDate) {
      if (new Date(endDate) <= new Date(startDate)) {
        next.endDate = "End date must be after start date.";
      }
      if (new Date(endDate) < new Date(new Date().toDateString())) {
        next.endDate = "End date must be today or later.";
      }
    }
    if (!hours.trim()) next.hours = "Hours are required.";
    if (!rate.trim()) next.rate = "Pay rate is required.";
    else if (!/\d/.test(rate)) next.rate = "Include a number (e.g. $45–55/hr).";
    if (!description.trim() || description.trim().length < 20) {
      next.description = "Add at least 20 characters describing the role.";
    }
    setFieldErrors(next);
    if (Object.keys(next).length > 0) {
      setError("Please fix the highlighted fields.");
      return false;
    }
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!validate()) return;

    setSaving(true);
    try {
      const result = await createJobPosting({
        clinicId,
        title: title.trim(),
        type: type as "Hygienist" | "Assistant" | "Dentist",
        startDate,
        endDate,
        hours: hours.trim(),
        rate: rate.trim(),
        description: description.trim(),
      });

      if (result.success) {
        if (!isPremium) {
          toast.message("Redirecting to payment…");
          const checkout = await createPostingCheckout(clinicId);
          if (checkout.url) {
            window.location.href = checkout.url;
            return;
          }
          toast.error(checkout.error || "Could not start checkout.");
        } else {
          setSaved(true);
          toast.success("Position posted");
          setTimeout(onPosted, 1500);
        }
      } else {
        toast.error("Failed to post position");
        setError("Failed to post position. Please try again.");
      }
    } catch {
      setError("Failed to post position. Please try again.");
      toast.error("Failed to post position. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const daysLeft = getDaysInfo();

  if (saved) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
          <h3 className="mt-4 text-lg font-semibold">Position Posted!</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Your position is now visible to dental professionals.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg">Post a Position</CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="title">Position Title <span className="text-destructive">*</span></Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Dental Hygienist, Dental Assistant"
              required
              minLength={3}
              aria-invalid={!!fieldErrors.title}
              className={cn(fieldErrors.title && "border-destructive")}
            />
            {fieldErrors.title && (
              <p className="text-[11px] text-destructive">{fieldErrors.title}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="type">Role Type</Label>
            <Select value={type} onValueChange={(v) => v && setType(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Hygienist">Dental Hygienist</SelectItem>
                <SelectItem value="Assistant">Dental Assistant</SelectItem>
                <SelectItem value="Dentist">Dentist</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="startDate">Start Date <span className="text-destructive">*</span></Label>
              <Input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                min={new Date().toISOString().split("T")[0]}
                required
                aria-invalid={!!fieldErrors.startDate}
                className={cn(fieldErrors.startDate && "border-destructive")}
              />
              {fieldErrors.startDate && (
                <p className="text-[11px] text-destructive">{fieldErrors.startDate}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="endDate">End Date <span className="text-destructive">*</span></Label>
              <Input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                min={startDate || new Date().toISOString().split("T")[0]}
                required
                aria-invalid={!!fieldErrors.endDate}
                className={cn(fieldErrors.endDate && "border-destructive")}
              />
              {fieldErrors.endDate && (
                <p className="text-[11px] text-destructive">{fieldErrors.endDate}</p>
              )}
            </div>
          </div>

          {daysLeft !== null && daysLeft > 0 && (
            <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" />
              This posting will be active for {daysLeft} day{daysLeft !== 1 ? "s" : ""} (expires at end date or 30 days, whichever is first)
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="hours">Hours <span className="text-destructive">*</span></Label>
              <Input
                id="hours"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="e.g., 40 hrs/week, 24 hrs"
                required
                aria-invalid={!!fieldErrors.hours}
                className={cn(fieldErrors.hours && "border-destructive")}
              />
              {fieldErrors.hours && (
                <p className="text-[11px] text-destructive">{fieldErrors.hours}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="rate">Pay Rate <span className="text-destructive">*</span></Label>
              <Input
                id="rate"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="e.g., $45–55/hr"
                required
                aria-invalid={!!fieldErrors.rate}
                className={cn(fieldErrors.rate && "border-destructive")}
              />
              {fieldErrors.rate && (
                <p className="text-[11px] text-destructive">{fieldErrors.rate}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description <span className="text-destructive">*</span></Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Describe the position, requirements, and what makes your clinic a great place to work..."
              required
              minLength={20}
              aria-invalid={!!fieldErrors.description}
              className={cn(fieldErrors.description && "border-destructive")}
            />
            {fieldErrors.description ? (
              <p className="text-[11px] text-destructive">{fieldErrors.description}</p>
            ) : (
              <p className="text-[10px] text-muted-foreground">{description.trim().length}/20+ characters</p>
            )}
          </div>

          {isPremium ? (
            <div className="rounded-md bg-primary/5 border border-primary/20 px-3 py-2 text-xs text-primary flex items-start gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>Premium members post unlimited positions at no extra charge.</span>
            </div>
          ) : (
            <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground flex items-start gap-2">
              <CreditCard className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>Standard posting fee: $35. You&apos;ll be redirected to complete payment after posting.</span>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? "Posting..." : isPremium ? "Post Position" : "Post Position — $35"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
