import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ResendConfirmationForm } from "@/components/auth/resend-confirmation-form";
import { AuthBrand } from "@/components/layout/logo";

const COPY = {
  missing: {
    title: "This confirmation link is incomplete",
    body: "The link is missing details we need. Open the latest confirmation email from TempChair, or request a new one below.",
  },
  expired: {
    title: "This confirmation link has expired",
    body: "Confirmation links only last for a short time. Request a new one below, or sign in if you already confirmed this account.",
  },
  invalid: {
    title: "This confirmation link is invalid",
    body: "The link is not valid or has already been used. Request a new one below, or sign in if your account is already active.",
  },
} as const;

type ConfirmErrorCode = keyof typeof COPY;

function firstParam(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim().toLowerCase();
}

function resolveCode(value: string | undefined): ConfirmErrorCode | null {
  if (value === "missing") return "missing";
  if (value === "expired" || value === "otp_expired") return "expired";
  if (value === "invalid" || value === "access_denied") return "invalid";
  return null;
}

export default async function ConfirmErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const params = await searchParams;
  const code = resolveCode(firstParam(params.code));
  const copy = code
    ? COPY[code]
    : {
        title: "We couldn't confirm your email",
        body: "That confirmation link didn't work. Request a new one below, or sign in if your account is already active.",
      };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md flex-col items-center justify-center px-4 py-16">
      <AuthBrand />
      <Card className="w-full">
        <CardContent className="p-8">
          <div className="text-center">
            <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
            <h1 className="mt-4 text-xl font-bold">{copy.title}</h1>
            <p className="mt-2 text-muted-foreground">{copy.body}</p>
          </div>
          <div className="mt-6">
            <ResendConfirmationForm includeEmailField idPrefix="confirm-error" />
          </div>
          <Link
            href="/sign-in"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-4 h-11 min-h-11 w-full")}
          >
            Go to sign in
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
