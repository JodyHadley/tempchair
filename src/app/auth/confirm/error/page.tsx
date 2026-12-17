import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ResendConfirmationForm } from "@/components/auth/resend-confirmation-form";

export default function ConfirmErrorPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md flex-col items-center justify-center px-4 py-16">
      <Card className="w-full">
        <CardContent className="p-8">
          <div className="text-center">
            <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
            <h1 className="mt-4 text-xl font-bold">We couldn&apos;t confirm your email</h1>
            <p className="mt-2 text-muted-foreground">
              That confirmation link is invalid or has expired. Enter your email and we&apos;ll send a new one.
            </p>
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
