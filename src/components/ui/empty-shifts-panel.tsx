"use client";

import Image from "next/image";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyShiftsPanel({
  title,
  description,
  actionLabel,
  href,
  onAction,
  className,
}: {
  title: string;
  description?: string;
  actionLabel?: string;
  href?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-border bg-neutral",
        className,
      )}
    >
      <div className="grid items-center gap-4 md:grid-cols-[minmax(0,280px)_1fr]">
        <div className="flex items-center justify-center bg-neutral px-4 pt-6 md:py-4">
          <Image
            src="/images/illustrations/empty-shifts.png"
            alt=""
            width={1152}
            height={864}
            className="h-auto w-full max-w-[280px] object-contain"
          />
        </div>
        <div className="px-6 pb-8 text-center md:py-8 md:pr-8 md:text-left">
          <h2 className="text-2xl font-medium tracking-[-0.03em] text-navy">
            {title}
          </h2>
          {description ? (
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
          {actionLabel && href ? (
            <Link
              href={href}
              className={cn(buttonVariants(), "mt-5 inline-flex")}
            >
              {actionLabel}
            </Link>
          ) : null}
          {actionLabel && onAction && !href ? (
            <Button className="mt-5" onClick={onAction}>
              {actionLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
