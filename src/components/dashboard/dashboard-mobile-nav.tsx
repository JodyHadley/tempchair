"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Home,
  MessageSquare,
  MoreHorizontal,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

export type MobileNavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  tab?: string;
  href?: string;
  badge?: number;
  more?: boolean;
};

export type MobileMoreItem = {
  id: string;
  label: string;
  description?: string;
  tab: string;
};

export function DashboardMobileNav({
  activeTab,
  onTabChange,
  items,
  moreItems = [],
  moreTitle = "More",
  moreDescription = "Other dashboard sections",
  moreFooter,
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
  items: MobileNavItem[];
  moreItems?: MobileMoreItem[];
  moreTitle?: string;
  moreDescription?: string;
  moreFooter?: React.ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreTabIds = new Set(moreItems.map((m) => m.tab));
  const moreActive = moreTabIds.has(activeTab);

  return (
    <>
      <div className="h-16 md:hidden" aria-hidden />

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/90 md:hidden pb-[env(safe-area-inset-bottom)]"
        aria-label="Dashboard"
      >
        <ul className="mx-auto flex h-16 max-w-lg items-stretch justify-around px-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = item.more
              ? moreActive
              : item.tab
                ? activeTab === item.tab
                : false;

            if (item.href) {
              return (
                <li key={item.id} className="flex min-w-0 flex-1">
                  <Link
                    href={item.href}
                    className="flex flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <Icon className="h-5 w-5" strokeWidth={2} />
                    <span className="truncate max-w-full">{item.label}</span>
                  </Link>
                </li>
              );
            }

            return (
              <li key={item.id} className="flex min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    if (item.more) {
                      setMoreOpen(true);
                      return;
                    }
                    if (item.tab) onTabChange(item.tab);
                  }}
                  className={cn(
                    "relative flex flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-medium transition-colors",
                    isActive ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={isActive ? 2.5 : 2} />
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground">
                        {item.badge > 9 ? "9+" : item.badge}
                      </span>
                    )}
                  </span>
                  <span className="truncate max-w-full">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {moreItems.length > 0 && (
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetContent
            side="bottom"
            className="rounded-t-2xl pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <SheetHeader className="text-left">
              <SheetTitle>{moreTitle}</SheetTitle>
              <SheetDescription>{moreDescription}</SheetDescription>
            </SheetHeader>
            <ul className="mt-2 space-y-1 px-2 pb-2">
              {moreItems.map((item) => {
                const active = activeTab === item.tab;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onTabChange(item.tab);
                        setMoreOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-3 py-3 text-left transition-colors",
                        active ? "bg-primary/10 text-primary" : "hover:bg-muted",
                      )}
                    >
                      <div>
                        <p className="text-sm font-medium">{item.label}</p>
                        {item.description && (
                          <p className="text-xs text-muted-foreground">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            {moreFooter}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

export function workerMobileNavItems(opts: {
  unreadMessages: number;
  messagesEnabled?: boolean;
}): MobileNavItem[] {
  const items: MobileNavItem[] = [
    { id: "home", label: "Home", icon: Home, tab: "overview" },
    { id: "apps", label: "Apps", icon: Briefcase, tab: "applications" },
  ];
  if (opts.messagesEnabled !== false) {
    items.push({
      id: "messages",
      label: "Messages",
      icon: MessageSquare,
      tab: "messages",
      badge: opts.unreadMessages,
    });
  }
  items.push({ id: "more", label: "More", icon: MoreHorizontal, more: true });
  return items;
}

export function workerMobileMoreItems(opts?: {
  credentialsEnabled?: boolean;
  reviewsEnabled?: boolean;
}): MobileMoreItem[] {
  const items: MobileMoreItem[] = [
    {
      id: "shifts",
      label: "Shifts",
      description: "Upcoming and completed",
      tab: "shifts",
    },
  ];
  if (opts?.credentialsEnabled !== false) {
    items.push({
      id: "credentials",
      label: "Credentials",
      description: "Licenses and documents",
      tab: "credentials",
    });
  }
  if (opts?.reviewsEnabled !== false) {
    items.push({
      id: "reviews",
      label: "Reviews",
      description: "Received and given",
      tab: "reviews",
    });
  }
  items.push({
    id: "settings",
    label: "Settings",
    description: "Password and email preferences",
    tab: "settings",
  });
  return items;
}

export function clinicMobileNavItems(opts: {
  pendingApps: number;
  unreadMessages: number;
  messagesEnabled?: boolean;
}): MobileNavItem[] {
  const items: MobileNavItem[] = [
    { id: "home", label: "Home", icon: Home, tab: "overview" },
    { id: "positions", label: "Positions", icon: Briefcase, tab: "positions" },
    {
      id: "applicants",
      label: "Applicants",
      icon: Users,
      tab: "applications",
      badge: opts.pendingApps,
    },
  ];
  if (opts.messagesEnabled !== false) {
    items.push({
      id: "messages",
      label: "Messages",
      icon: MessageSquare,
      tab: "messages",
      badge: opts.unreadMessages,
    });
  }
  items.push({ id: "more", label: "More", icon: MoreHorizontal, more: true });
  return items;
}

export function clinicMobileMoreItems(opts?: { reviewsEnabled?: boolean }): MobileMoreItem[] {
  const items: MobileMoreItem[] = [];
  if (opts?.reviewsEnabled !== false) {
    items.push({
      id: "reviews",
      label: "Reviews",
      description: "Received and given",
      tab: "reviews",
    });
  }
  items.push(
    {
      id: "billing",
      label: "Billing",
      description: "Plans and receipts",
      tab: "billing",
    },
    {
      id: "settings",
      label: "Settings",
      description: "Password and account",
      tab: "settings",
    },
  );
  return items;
}

export function MobileMoreFooterLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <div className="px-2 pb-2">
      <Link
        href={href}
        className="block rounded-lg border border-dashed px-3 py-3 text-center text-sm font-medium text-primary hover:bg-primary/5"
      >
        {children}
      </Link>
    </div>
  );
}
