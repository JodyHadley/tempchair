"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Menu, LogOut, LayoutDashboard, HelpCircle, X, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHelp } from "@/lib/help-context";
import { useAuth } from "@/lib/auth-context";
import { dashboardHrefForRole, headerShowsSignInButton } from "@/lib/auth/auth-user";
import { Logo } from "@/components/layout/logo";
import { getUnreadMessageCount } from "@/lib/db/message-actions";
import { getPublicFeatureFlags } from "@/lib/feature-flags/actions";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/feature-flags/keys";

const publicNav = [
  { name: "Find Dental Professionals", href: "/workers" },
  { name: "Find Jobs", href: "/jobs" },
  { name: "Clinics", href: "/clinics" },
  { name: "Pricing", href: "/pricing" },
];

const workerNav = [
  { name: "Find Jobs", href: "/jobs" },
  { name: "Dashboard", href: "/dashboard" },
];

const clinicNav = [
  { name: "Find Dental Professionals", href: "/workers" },
  { name: "Dashboard", href: "/dashboard" },
];

const adminNav = [
  { name: "Admin", href: "/admin" },
  { name: "Find Workers", href: "/workers" },
  { name: "Clinics", href: "/clinics" },
];

const HELP_TIP_KEY = "help-tip-dismissed";

function subscribeToHelpTip(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function readHelpTipVisible() {
  try {
    return localStorage.getItem(HELP_TIP_KEY) !== "1";
  } catch {
    return true;
  }
}

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpTipOverride, setHelpTipOverride] = useState<boolean | null>(null);
  const [unread, setUnread] = useState<{ key: string; count: number } | null>(null);
  const [messagesEnabled, setMessagesEnabled] = useState(DEFAULT_FEATURE_FLAGS.messages);
  const { user, isLoading, signOut } = useAuth();
  const { helpMode, toggleHelp } = useHelp();
  const router = useRouter();
  const storedHelpTip = useSyncExternalStore(
    subscribeToHelpTip,
    readHelpTipVisible,
    () => false,
  );
  const showHelpTip = user ? (helpTipOverride ?? storedHelpTip) : false;
  const unreadKey =
    user && (user.role === "worker" || user.role === "clinic")
      ? `${user.role}:${user.id}`
      : null;
  const unreadMessages = unread?.key === unreadKey ? unread.count : 0;

  const navigation = !user
    ? publicNav
    : user.role === "worker"
      ? workerNav
      : user.role === "admin"
        ? adminNav
        : clinicNav;
  const showSignIn = headerShowsSignInButton(user, isLoading);
  const accountHref = dashboardHrefForRole(user?.role);

  useEffect(() => {
    let cancelled = false;
    getPublicFeatureFlags()
      .then((flags) => {
        if (!cancelled) setMessagesEnabled(flags.messages);
      })
      .catch(() => {
        if (!cancelled) setMessagesEnabled(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user || (user.role !== "worker" && user.role !== "clinic")) return;
    const key = `${user.role}:${user.id}`;
    let cancelled = false;
    getUnreadMessageCount(user.id, user.role)
      .then((count) => {
        if (!cancelled) setUnread({ key, count });
      })
      .catch(() => {
        if (!cancelled) setUnread({ key, count: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  function dismissHelpTip() {
    try {
      localStorage.setItem(HELP_TIP_KEY, "1");
    } catch {
      /* ignore */
    }
    setHelpTipOverride(false);
  }

  return (
    <>
    <header className="sticky top-0 z-50 w-full border-b border-border bg-white">
      <div className="mx-auto flex h-[72px] max-w-7xl items-stretch justify-between px-4 sm:px-6 lg:px-8">
        {/* Horizontal lockup sits inside the 64px bar without stretching */}
        <Link
          href="/"
          className="flex h-full items-center py-0"
          aria-label="TempChair home"
        >
          <Logo size="lg" fillHeight />
        </Link>

        <nav className="hidden items-center gap-6 lg:flex xl:gap-8">
          {navigation.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className="text-[15px] font-medium tracking-[-0.005em] text-navy transition-colors hover:text-primary"
            >
              {item.name}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {isLoading ? (
            <div className="h-8 w-20" />
          ) : user && !showSignIn ? (
            <>
            {messagesEnabled && user.role !== "admin" ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push(`${accountHref}?tab=messages`)}
              title="Messages"
              className="relative gap-1.5"
            >
              <MessageSquare className="h-4 w-4" />
              <span className="text-sm hidden lg:inline">Messages</span>
              {unreadMessages > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                  {unreadMessages > 9 ? "9+" : unreadMessages}
                </span>
              )}
            </Button>
            ) : null}
            <Button
              variant={helpMode ? "default" : "ghost"}
              size="sm"
              onClick={toggleHelp}
              title={helpMode ? "Exit help mode" : "Turn on guided help"}
              className="relative gap-1.5"
            >
              <HelpCircle className="h-4 w-4" />
              <span className="text-sm">Help</span>
              {helpMode && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-primary border-2 border-background" />
              )}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors hover:bg-muted focus:outline-none" />
                }
              >
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                    {user.initials}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden lg:inline">{user.name}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8}>
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{user.name}</span>
                      <span className="text-xs text-muted-foreground">{user.email}</span>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => router.push(accountHref)}
                >
                  <LayoutDashboard className="h-4 w-4" />
                  {user.role === "admin" ? "Admin" : "Dashboard"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut}>
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            </>
          ) : (
            <>
              <Link href="/sign-in" className={cn(buttonVariants({ variant: "ghost" }), "text-muted-foreground")}>
                Sign In
              </Link>
              <Link href="/sign-up" className={cn(buttonVariants({ variant: "gold" }), "h-10 px-4")}>
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu — sized to match logo weight in the 64px bar */}
        <div className="flex items-center self-center lg:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 rounded-md [&_svg]:size-7"
                  aria-label="Open menu"
                />
              }
            >
              <Menu className="size-8" strokeWidth={2} />
              <span className="sr-only">Toggle menu</span>
            </SheetTrigger>
            <SheetContent side="right" className="w-[85vw] max-w-80">
              <div className="flex flex-col gap-6 px-5 pt-8 pb-6">
                <Link
                  href="/"
                  className="flex h-14 items-center"
                  onClick={() => setMobileOpen(false)}
                  aria-label="TempChair home"
                >
                  <Logo size="lg" fillHeight />
                </Link>

                {user && (
                  <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                        {user.initials}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{user.name}</p>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </div>
                  </div>
                )}

                <nav className="flex flex-col gap-4">
                  {navigation.map((item) => (
                    <Link
                      key={item.name}
                      href={item.href}
                      className="text-base font-medium text-muted-foreground transition-colors hover:text-foreground"
                      onClick={() => setMobileOpen(false)}
                    >
                      {item.name}
                    </Link>
                  ))}
                </nav>

                <div className="flex flex-col gap-3 border-t pt-4">
                  {user && !showSignIn ? (
                    <>
                      {messagesEnabled && user.role !== "admin" ? (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setMobileOpen(false);
                          router.push(`${accountHref}?tab=messages`);
                        }}
                      >
                        <MessageSquare className="mr-2 h-4 w-4" />
                        Messages
                        {unreadMessages > 0 ? ` (${unreadMessages})` : ""}
                      </Button>
                      ) : null}
                      <Button
                        variant={helpMode ? "default" : "outline"}
                        onClick={() => {
                          toggleHelp();
                          setMobileOpen(false);
                        }}
                      >
                        <HelpCircle className="mr-2 h-4 w-4" />
                        {helpMode ? "Exit Help Mode" : "Help Mode"}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setMobileOpen(false);
                          signOut();
                        }}
                      >
                        <LogOut className="mr-2 h-4 w-4" />
                        Sign Out
                      </Button>
                    </>
                  ) : (
                    <>
                      <Link
                        href="/sign-in"
                        className={cn(buttonVariants({ variant: "outline" }))}
                        onClick={() => setMobileOpen(false)}
                      >
                        Sign In
                      </Link>
                      <Link
                        href="/sign-up"
                        className={cn(buttonVariants({ variant: "gold" }))}
                        onClick={() => setMobileOpen(false)}
                      >
                        Get Started
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
    {user && showHelpTip && !helpMode && (
      <div className="border-b bg-primary/5">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">New here?</span>{" "}
            Turn on <strong>Help</strong> for guided tooltips on your dashboard.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                toggleHelp();
                dismissHelpTip();
              }}
            >
              <HelpCircle className="h-3.5 w-3.5 mr-1" />
              Try Help
            </Button>
            <Button size="icon-sm" variant="ghost" onClick={dismissHelpTip} aria-label="Dismiss tip">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
