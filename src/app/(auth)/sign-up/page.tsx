"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Users, Building2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { GoogleSignInButton } from "@/components/auth/google-button";
import { signUp } from "@/lib/db/auth-actions";
import type { AuthFailure } from "@/lib/auth/contract";
import { TurnstileField } from "@/components/auth/turnstile-field";
import { EmailConsentFields } from "@/components/email/email-consent-fields";
import { AuthBrand } from "@/components/layout/logo";
import { useCountdown } from "@/components/auth/use-seconds-remaining";
import { safeReturnPath } from "@/lib/auth/safe-return-path";

function fieldMessage(failure: AuthFailure | null) {
  if (!failure) return "";
  if (failure.code === "captcha_failed") return "Verification failed. Please try again.";
  if (failure.code === "rate_limited") {
    const seconds = failure.retryAfter && failure.retryAfter > 0 ? failure.retryAfter : 60;
    return `Too many sign-up attempts. Try again in ${seconds} seconds.`;
  }
  if (failure.code === "invalid_input") return "Check the highlighted fields and try again.";
  if (failure.code === "invalid_credentials") return "Email or password is incorrect.";
  if (failure.code === "email_not_confirmed") {
    return "Confirm your email before continuing. We can send the link again.";
  }
  if (failure.code === "password_pwned") {
    return "This password has appeared in a data breach. Please choose a different one.";
  }
  if (failure.code === "server_error") return "Something went wrong, please try again.";
  return "Something went wrong, please try again.";
}

function SignUpForm() {
  const searchParams = useSearchParams();
  const initialRole = searchParams.get("role") === "clinic" ? "clinic" : searchParams.get("role") === "worker" ? "worker" : null;
  const next = searchParams.get("next");
  const [role, setRole] = useState<"worker" | "clinic" | null>(initialRole);
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [pending, setPending] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [lock, setLock] = useState<{ token: number; seconds: number } | null>(null);
  const [specialty, setSpecialty] = useState("Hygienist");
  const router = useRouter();
  const { user } = useAuth();
  const remaining = useCountdown(lock?.seconds ?? null, lock?.token ?? 0);
  const fieldErrors = failure?.code === "invalid_input" ? failure.fieldErrors ?? {} : {};
  const focusKey = failure?.code === "invalid_input" ? Object.keys(fieldErrors).join("|") : "";
  const liveMessage = fieldMessage(failure);
  const locked = remaining > 0;

  useEffect(() => {
    const first = focusKey.split("|").find(Boolean);
    if (first) document.getElementById(first)?.focus();
  }, [focusKey]);

  if (user) {
    router.replace(safeReturnPath(next, "/dashboard"));
    return null;
  }

  async function handleSubmit(formData: FormData) {
    setPending(true);
    setFailure(null);
    try {
      const result = await signUp(formData);
      if (result?.ok === false) {
        setFailure(result);
        if (result.code === "captcha_failed") setTurnstileReset((key) => key + 1);
        if (result.code === "rate_limited") {
          const seconds = result.retryAfter && result.retryAfter > 0 ? result.retryAfter : 60;
          setLock({ token: Date.now(), seconds });
        }
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-lg flex-col items-center justify-center px-4 py-16">
      <AuthBrand />
      <Card className="w-full">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Create Your Account</CardTitle>
          <CardDescription>
            Join TempChair and start connecting today.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!role ? (
            <div className="space-y-4">
              <GoogleSignInButton />

              <div className="relative my-1">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t" /></div>
                <div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-2 text-muted-foreground">or sign up with email</span></div>
              </div>

              <p className="text-center text-sm font-medium text-muted-foreground">
                I am a...
              </p>
              <div className="grid grid-cols-2 gap-4">
                <Button
                  variant="outline"
                  className="h-auto min-h-11 flex-col gap-2 py-6 hover:border-primary"
                  onClick={() => setRole("worker")}
                >
                  <Users className="h-8 w-8 text-primary" />
                  <span className="font-semibold">Dental Professional</span>
                  <span className="text-xs text-muted-foreground">
                    Hygienist, Assistant, Dentist
                  </span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto min-h-11 flex-col gap-2 py-6 hover:border-primary"
                  onClick={() => setRole("clinic")}
                >
                  <Building2 className="h-8 w-8 text-primary" />
                  <span className="font-semibold">Dental Clinic</span>
                  <span className="text-xs text-muted-foreground">
                    Hiring temp staff
                  </span>
                </Button>
              </div>
            </div>
          ) : (
            <form action={handleSubmit} className="space-y-4">
              <input type="hidden" name="role" value={role} />
              <input type="hidden" name="specialty" value={role === "worker" ? specialty : ""} />
              <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                {role === "worker" ? (
                  <Users className="h-4 w-4 text-primary" />
                ) : (
                  <Building2 className="h-4 w-4 text-primary" />
                )}
                <span>
                  Signing up as a{" "}
                  <strong>
                    {role === "worker" ? "Dental Professional" : "Dental Clinic"}
                  </strong>
                </span>
                <button
                  type="button"
                  className="ml-auto inline-flex min-h-11 items-center text-xs text-primary hover:underline"
                  onClick={() => { setRole(null); setFailure(null); }}
                >
                  Change
                </button>
              </div>

              <div role="status" aria-live="polite" aria-atomic="true" className="text-sm">
                {liveMessage ? (
                  <div className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">
                    <p>{liveMessage}</p>
                    {locked ? <p aria-hidden="true" className="mt-1">Try again in {remaining}s</p> : null}
                  </div>
                ) : null}
              </div>

              {role === "worker" ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <Field
                      id="firstName"
                      name="firstName"
                      label="First Name"
                      placeholder="Jane"
                      autoComplete="given-name"
                      error={fieldErrors.firstName}
                    />
                    <Field
                      id="lastName"
                      name="lastName"
                      label="Last Name"
                      placeholder="Smith"
                      autoComplete="family-name"
                      error={fieldErrors.lastName}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="specialty">Specialty</Label>
                    <Select value={specialty} onValueChange={(value) => value && setSpecialty(value)}>
                      <SelectTrigger id="specialty" className="min-h-11" aria-invalid={fieldErrors.specialty ? true : undefined}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Hygienist">Dental Hygienist</SelectItem>
                        <SelectItem value="Assistant">Dental Assistant</SelectItem>
                        <SelectItem value="Dentist">Dentist</SelectItem>
                      </SelectContent>
                    </Select>
                    {fieldErrors.specialty ? (
                      <p id="specialty-error" className="text-sm text-destructive">{fieldErrors.specialty}</p>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  <Field
                    id="clinicName"
                    name="clinicName"
                    label="Clinic Name"
                    placeholder="Boise Family Dental"
                    autoComplete="organization"
                    error={fieldErrors.clinicName}
                  />
                  <Field
                    id="contactName"
                    name="contactName"
                    label="Contact Name"
                    placeholder="Dr. John Smith"
                    autoComplete="name"
                    error={fieldErrors.contactName}
                  />
                </>
              )}

              <Field
                id="email"
                name="email"
                label="Email"
                type="email"
                placeholder={role === "worker" ? "jane@example.com" : "office@clinic.com"}
                autoComplete="email"
                error={fieldErrors.email}
              />
              <Field
                id="password"
                name="password"
                label="Password"
                type="password"
                placeholder="Create a password (8+ characters)"
                autoComplete="new-password"
                minLength={8}
                error={fieldErrors.password}
              />

              {role === "worker" ? <EmailConsentFields /> : <EmailConsentFields includeJobAlerts={false} />}

              <TurnstileField resetKey={turnstileReset} />

              <Button type="submit" className="h-11 min-h-11 w-full" size="lg" disabled={pending || locked}>
                {pending ? "Creating Account..." : "Create Account"}
              </Button>

              <p className="text-center text-sm text-muted-foreground">
                Already have an account?{" "}
                <Link
                  href={next ? `/sign-in?next=${encodeURIComponent(safeReturnPath(next, "/jobs"))}` : "/sign-in"}
                  className="font-medium text-primary hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Field({
  id,
  name,
  label,
  error,
  type = "text",
  placeholder,
  autoComplete,
  minLength,
}: {
  id: string;
  name: string;
  label: string;
  error?: string;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  minLength?: number;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        minLength={minLength}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="h-11"
      />
      {error ? <p id={errorId} className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpForm />
    </Suspense>
  );
}
