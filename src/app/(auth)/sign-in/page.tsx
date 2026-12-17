"use client";

import Link from "next/link";
import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { GoogleSignInButton } from "@/components/auth/google-button";
import {
  signInWithPassword,
  type SignInErrorCode,
} from "@/lib/auth/sign-in-action";

const SIGN_IN_ERRORS: Record<
  SignInErrorCode,
  { title: string; body: string }
> = {
  email_not_confirmed: {
    title: "Confirm your email first",
    body: "This account is waiting on a confirmation link. Open the email we sent, then come back and sign in.",
  },
  rate_limited: {
    title: "Too many attempts",
    body: "Wait a few minutes before trying again.",
  },
  captcha_failed: {
    title: "Verification failed",
    body: "The sign-in check did not pass. Try again.",
  },
};

function SignInForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [code, setCode] = useState<SignInErrorCode | null>(null);
  const [loading, setLoading] = useState(false);
  const { user, signIn } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user) router.replace(user.role === "admin" ? "/admin" : "/dashboard");
  }, [user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCode(null);
    setLoading(true);
    try {
      const gate = await signInWithPassword({ email, password });
      if (!gate.ok) {
        setCode(gate.code);
        return;
      }
      // The placeholder action does not set a session. Drop this client
      // call when phase1/backend-hardening's action signs the user in.
      const result = await signIn(email, password);
      if (!result.success) {
        setError(result.error || "Invalid credentials");
      }
    } finally {
      setLoading(false);
    }
  }

  const gateError = code ? SIGN_IN_ERRORS[code] : null;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md flex-col items-center justify-center px-4 py-16">
      <Card className="w-full">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Welcome Back</CardTitle>
          <CardDescription>
            Sign in to your TempChair account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            {gateError && (
              <div
                className={
                  code === "email_not_confirmed"
                    ? "rounded-md bg-primary/10 px-3 py-2 text-sm"
                    : "rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
                }
              >
                <p className="font-medium">{gateError.title}</p>
                <p className="mt-1">{gateError.body}</p>
                {code === "email_not_confirmed" && (
                  <Link
                    href={
                      email
                        ? `/sign-up/check-email?email=${encodeURIComponent(email)}`
                        : "/sign-up/check-email"
                    }
                    className="mt-2 inline-block font-medium text-primary hover:underline"
                  >
                    Check your email
                  </Link>
                )}
              </div>
            )}
            {error && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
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
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {/* CAPTCHA widget mounts here and supplies captchaToken. */}
            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </Button>

            <div className="relative my-2">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t" /></div>
              <div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-2 text-muted-foreground">or</span></div>
            </div>

            <GoogleSignInButton />

            <p className="text-center text-sm text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link href="/sign-up" className="font-medium text-primary hover:underline">
                Sign up
              </Link>
            </p>
          </form>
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
