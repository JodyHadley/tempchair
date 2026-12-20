"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toggleFeatureFlag } from "@/lib/feature-flags/actions";
import {
  FEATURE_FLAG_KEYS,
  FEATURE_FLAG_LABELS,
  type FeatureFlagKey,
  type FeatureFlags,
} from "@/lib/feature-flags/keys";

export function AdminFeatureToggles({ initialFlags }: { initialFlags: FeatureFlags }) {
  const [flags, setFlags] = useState(initialFlags);
  const [pendingKey, setPendingKey] = useState<FeatureFlagKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleToggle(key: FeatureFlagKey) {
    if (pendingKey) return;
    const previous = flags;
    const optimistic = { ...flags, [key]: !flags[key] };
    setFlags(optimistic);
    setPendingKey(key);
    setError(null);

    try {
      const result = await toggleFeatureFlag(key);
      if (!result.success) {
        setFlags(previous);
        setError(result.error);
        toast.error(result.error);
        return;
      }
      setFlags(result.flags);
      toast.success(
        `${FEATURE_FLAG_LABELS[key]} ${result.enabled ? "turned on" : "turned off"}`,
      );
    } catch {
      setFlags(previous);
      const message = "Could not update that feature. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setPendingKey(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Feature toggles</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Turn platform features on or off. Changes apply immediately across TempChair.
        </p>
        {error ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {FEATURE_FLAG_KEYS.map((key) => {
            const enabled = flags[key];
            const pending = pendingKey === key;
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div>
                  <p className="text-sm font-medium">{FEATURE_FLAG_LABELS[key]}</p>
                  <p className="text-xs text-muted-foreground">
                    {enabled ? "On" : "Off"}
                    {pending ? " — saving…" : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={enabled ? "default" : "outline"}
                  aria-pressed={enabled}
                  disabled={pendingKey !== null}
                  onClick={() => handleToggle(key)}
                >
                  {enabled ? "Turn off" : "Turn on"}
                </Button>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
