"use client";

import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

const STEPS = [
  { key: "open", label: "Open" },
  { key: "filled", label: "Filled" },
  { key: "completed", label: "Completed" },
] as const;

type JobStatus = "open" | "filled" | "completed" | "cancelled";

function stepIndex(status: JobStatus): number {
  if (status === "open") return 0;
  if (status === "filled") return 1;
  if (status === "completed") return 2;
  return -1; // cancelled
}

/**
 * Visual hiring lifecycle: Open → Filled → Completed.
 * Cancelled shows a single muted state.
 */
export function LifecycleStrip({
  status,
  className,
  compact = false,
}: {
  status: string;
  className?: string;
  compact?: boolean;
}) {
  const s = status as JobStatus;

  if (s === "cancelled") {
    return (
      <div
        className={cn(
          "inline-flex items-center rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-1 text-xs font-medium text-destructive",
          className,
        )}
      >
        Cancelled
      </div>
    );
  }

  const current = stepIndex(s);
  if (current < 0) return null;

  return (
    <div
      className={cn(
        "flex items-center gap-0",
        compact ? "text-[10px]" : "text-xs",
        className,
      )}
      aria-label={`Position status: ${STEPS[current].label}`}
    >
      {STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={step.key} className="flex items-center">
            {i > 0 && (
              <div
                className={cn(
                  "h-0.5 w-3 sm:w-5",
                  i <= current ? "bg-primary" : "bg-border",
                )}
              />
            )}
            <div
              className={cn(
                "flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium transition-colors",
                done && "border-primary/40 bg-primary/10 text-primary",
                active && "border-primary bg-primary text-primary-foreground",
                !done && !active && "border-border bg-muted/50 text-muted-foreground",
              )}
            >
              {done ? (
                <Check className={cn(compact ? "h-2.5 w-2.5" : "h-3 w-3")} />
              ) : (
                <span
                  className={cn(
                    "rounded-full",
                    compact ? "h-1.5 w-1.5" : "h-2 w-2",
                    active ? "bg-primary-foreground" : "bg-muted-foreground/40",
                  )}
                />
              )}
              <span>{step.label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
