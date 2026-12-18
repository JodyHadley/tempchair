import { cookies } from "next/headers";
import Link from "next/link";
import { Mail } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SIGNUP_EMAIL_COOKIE } from "@/lib/auth/contract";
import { ResendConfirmationForm } from "@/components/auth/resend-confirmation-form";
import { AuthBrand } from "@/components/layout/logo";

export default async function CheckEmailPage() {
  const jar = await cookies();
  const email = jar.get(SIGNUP_EMAIL_COOKIE)?.value;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md flex-col items-center justify-center px-4 py-16">
      <AuthBrand />
      <Card className="w-full">
        <CardContent className="p-8 text-center">
          <Mail className="mx-auto h-12 w-12 text-primary" />
          <h1 className="mt-4 text-xl font-bold">Check your email</h1>
          <p className="mt-2 text-muted-foreground">
            {email ? (
              <>
                We sent a confirmation link to <strong>{email}</strong>.
              </>
            ) : (
              <>We sent a confirmation link to your email address.</>
            )}{" "}
            Open it to activate your TempChair account, then sign in.
          </p>
          <p className="mt-4 text-sm text-muted-foreground">
            It can take a minute to arrive. Check spam if you don&apos;t see it.
          </p>
          <div className="mt-6">
            <ResendConfirmationForm idPrefix="check-email" />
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
