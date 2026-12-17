import Link from "next/link";
import { Mail } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function firstParam(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export default async function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const params = await searchParams;
  const email = firstParam(params.email);
  const signInHref = email
    ? `/sign-in?email=${encodeURIComponent(email)}`
    : "/sign-in";

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md flex-col items-center justify-center px-4 py-16">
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
            If you used the wrong address, sign up again with the right one.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              href={signInHref}
              className={cn(buttonVariants({ size: "lg" }), "w-full")}
            >
              Go to sign in
            </Link>
            <Link href="/sign-up" className="text-sm font-medium text-primary hover:underline">
              Use a different email
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
