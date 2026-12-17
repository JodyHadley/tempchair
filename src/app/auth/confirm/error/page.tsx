import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const COPY = {
  expired: {
    title: "This confirmation link has expired",
    body: "Confirmation links only last for a short time. Sign in if you already confirmed this account, or sign up again to get a new link.",
  },
  invalid: {
    title: "This confirmation link is invalid",
    body: "The link is incomplete or has already been used. Sign in if your account is already active, or sign up again.",
  },
  missing: {
    title: "This confirmation link is incomplete",
    body: "Open the latest confirmation email from TempChair, or sign up again if that message is gone.",
  },
} as const;

type ConfirmErrorCode = keyof typeof COPY;

function firstParam(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim().toLowerCase();
  return trimmed ? trimmed : undefined;
}

function resolveCode(value: string | undefined): ConfirmErrorCode | null {
  if (value === "expired" || value === "otp_expired") return "expired";
  if (value === "invalid" || value === "access_denied") return "invalid";
  if (value === "missing") return "missing";
  return null;
}

export default async function ConfirmErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[]; error?: string | string[] }>;
}) {
  const params = await searchParams;
  const code = resolveCode(firstParam(params.code) ?? firstParam(params.error));
  const copy = code
    ? COPY[code]
    : {
        title: "We couldn't confirm your email",
        body: "The link didn't work. Sign in if your account is already active, or start again from the sign-up page.",
      };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md flex-col items-center justify-center px-4 py-16">
      <Card className="w-full">
        <CardContent className="p-8 text-center">
          <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
          <h1 className="mt-4 text-xl font-bold">{copy.title}</h1>
          <p className="mt-2 text-muted-foreground">{copy.body}</p>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              href="/sign-in"
              className={cn(buttonVariants({ size: "lg" }), "w-full")}
            >
              Go to sign in
            </Link>
            <Link
              href="/sign-up"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full")}
            >
              Create an account
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
