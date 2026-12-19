"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyShiftsPanel } from "@/components/ui/empty-shifts-panel";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  href,
  tip,
  illustration = false,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  href?: string;
  tip?: string;
  illustration?: boolean;
}) {
  if (illustration) {
    return (
      <div>
        <EmptyShiftsPanel
          title={title}
          description={description}
          actionLabel={actionLabel}
          href={href}
          onAction={onAction}
        />
        {tip ? (
          <p className="mt-3 text-center text-xs text-muted-foreground">{tip}</p>
        ) : null}
      </div>
    );
  }

  return (
    <Card className="bg-neutral">
      <CardContent className="flex flex-col items-center p-8 text-center">
        {Icon && (
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-md bg-primary/10">
            <Icon className="h-6 w-6 text-primary" />
          </div>
        )}
        <p className="text-sm font-medium">{title}</p>
        {description && (
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
        )}
        {actionLabel && href && (
          <Link
            href={href}
            className={cn(buttonVariants({ size: "sm" }), "mt-4")}
          >
            {actionLabel}
          </Link>
        )}
        {actionLabel && onAction && !href && (
          <Button size="sm" className="mt-4" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
        {tip && (
          <p className="mt-3 max-w-xs text-xs text-muted-foreground">{tip}</p>
        )}
      </CardContent>
    </Card>
  );
}
