"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { GoogleSignInButton } from "@/components/auth/google-button";
import { signInWithPassword } from "@/lib/auth/sign-in-action";
import type { AuthFailure } from "@/lib/auth/contract";
import { ResendConfirmationForm } from "@/components/auth/resend-confirmation-form";
import { AuthBrand } from "@/components/layout/logo";
import { useCountdown } from "@/components/auth/use-seconds-remaining";
import { safeReturnPath } from "@/lib/auth/safe-return-path";
import { destinationAfterSignIn } from "@/lib/auth/sign-in-redirect";

function gateMessage(failure: AuthFailure | null) {
  if (!failure) return "";
  if (failure.code === "email_not_confirmed") {
    return "Confirm your email before signing in. We can send the link again.";
  }
  if (failure.code === "rate_limited") {
    const seconds = failure.retryAfter && failure.retryAfter > 0 ? failure.retryAfter : 60;
    return `Too many sign-in attempts. Try again in ${seconds} seconds.`;
  }
  if (failure.code === "captcha_failed") return "Verification failed. Please try again.";
  if (failure.code === "invalid_input") return "Check the highlighted fields and try again.";
  if (failure.code === "invalid_credentials") return "Email or password is incorrect.";
  if (failure.code === "server_error") return "Something went wrong, please try again.";
  return "Something went wrong, please try again.";
}

function SignInForm() {
  const searchParams = useSearchParams();
  const verified = searchParams.get("verified") === "1";
  const next = searchParams.get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [loading, setLoading] = useState(false);
  const [lock, setLock] = useState<{ token: number; seconds: number } | null>(null);
  const { user, refreshSession } = useAuth();
  const router = useRouter();
  const followingServerRedirect = useRef(false);
  const remaining = useCountdown(lock?.seconds ?? null, lock?.token ?? 0);
  const locked = remaining > 0;
  const fieldErrors = failure?.code === "invalid_input" ? failure.fieldErrors ?? {} : {};
  const focusKey = failure?.code === "invalid_input" ? Object.keys(fieldErrors).join("|") : "";
  const liveMessage = gateMessage(failure);

  useEffect(() => {
    if (followingServerRedirect.current) return;
    if (user) {
      router.replace(user.role === "admin" ? "/admin" : safeReturnPath(next, "/dashboard"));
    }
  }, [user, router, next]);

  useEffect(() => {
    const first = focusKey.split("|").find(Boolean);
    if (first) document.getElementById(first)?.focus();
  }, [focusKey]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFailure(null);
    setLoading(true);
    try {
      const gate = await signInWithPassword({ email, password, next: next ?? undefined });
      if (!gate.ok) {
        setFailure(gate);
        if (gate.code === "rate_limited") {
          const seconds = gate.retryAfter && gate.retryAfter > 0 ? gate.retryAfter : 60;
          setLock({ token: Date.now(), seconds });
        }
        return;
      }
      // The server action set the session cookies. Refresh client auth before
      // navigating so the destination page and header see the signed-in user.
      followingServerRedirect.current = true;
      const authUser = await refreshSession();
      router.push(
        destinationAfterSignIn({
          role: authUser?.role,
          redirectTo: gate.redirectTo,
          next,
        }),
      );
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md flex-col items-center justify-center px-4 py-16">
      <AuthBrand />
      <Card className="w-full">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Welcome Back</CardTitle>
          <CardDescription>
            Sign in to your TempChair account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {verified ? (
            <div role="status" aria-live="polite" className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm">
              Your email is confirmed. You can sign in now.
            </div>
          ) : null}
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div role="status" aria-live="polite" aria-atomic="true">
              {liveMessage ? (
                <div className={failure?.code === "email_not_confirmed" ? "rounded-md bg-primary/10 px-3 py-2 text-sm" : "rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"}>
                  <p>{liveMessage}</p>
                  {locked ? <p aria-hidden="true" className="mt-1">Try again in {remaining}s</p> : null}
                </div>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={fieldErrors.email ? true : undefined}
                aria-describedby={fieldErrors.email ? "email-error" : undefined}
                className="h-11"
                required
              />
              {fieldErrors.email ? <p id="email-error" className="text-sm text-destructive">{fieldErrors.email}</p> : null}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/forgot-password" className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={fieldErrors.password ? true : undefined}
                aria-describedby={fieldErrors.password ? "password-error" : undefined}
                className="h-11"
                required
              />
              {fieldErrors.password ? <p id="password-error" className="text-sm text-destructive">{fieldErrors.password}</p> : null}
            </div>
            <Button type="submit" className="h-11 min-h-11 w-full" size="lg" disabled={loading || locked}>
              {loading ? "Signing in..." : "Sign In"}
            </Button>

            <div className="relative my-2">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t" /></div>
              <div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-2 text-muted-foreground">or</span></div>
            </div>

            <GoogleSignInButton />

            <p className="text-center text-sm text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link
                href={next ? `/sign-up?next=${encodeURIComponent(safeReturnPath(next, "/jobs"))}` : "/sign-up"}
                className="font-medium text-primary hover:underline"
              >
                Sign up
              </Link>
            </p>
          </form>
          {failure?.code === "email_not_confirmed" ? (
            <div className="mt-4 border-t pt-4">
              <ResendConfirmationForm defaultEmail={email} idPrefix="sign-in-resend" />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
