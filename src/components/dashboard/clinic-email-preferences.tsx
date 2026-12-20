"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { updateClinicEmailPreferences } from "@/lib/email/preference-actions";

export function ClinicEmailPreferences({
  marketingOptIn,
  suppressed,
  onSaved,
}: {
  marketingOptIn: boolean;
  suppressed: boolean;
  onSaved?: () => void;
}) {
  const [marketing, setMarketing] = useState(suppressed ? false : marketingOptIn);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const result = await updateClinicEmailPreferences({
        marketingOptIn: marketing,
      });
      if (result.success) {
        toast.success("Email preferences saved");
        onSaved?.();
      } else {
        toast.error(result.error || "Could not save email preferences");
      }
    } catch {
      toast.error("Could not save email preferences");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card id="email-preferences">
      <CardHeader>
        <CardTitle className="text-base">Email Preferences</CardTitle>
        <CardDescription>
          TempChair news for your claimed clinic. Messages about applicants and your account stay on.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {suppressed ? (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            You previously unsubscribed from all non-essential TempChair emails. This switch stays off until you turn it on and save. Saving an on switch starts those emails again.
          </p>
        ) : null}
        <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            checked={marketing}
            onChange={(event) => setMarketing(event.target.checked)}
          />
          <span>
            <span className="font-medium">Site promotions &amp; news</span>
            <span className="mt-0.5 block text-muted-foreground">Email me TempChair tips, updates, and promotions</span>
          </span>
        </label>
        <Button type="button" onClick={() => void save()} disabled={saving}>
          {saving ? "Saving..." : "Save email preferences"}
        </Button>
      </CardContent>
    </Card>
  );
}
