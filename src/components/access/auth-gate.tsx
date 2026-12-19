import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { signInHref, signUpHref } from "@/lib/auth/safe-return-path";

export function AuthGate({
  title,
  description,
  returnPath,
  signUpRole,
}: {
  title: string;
  description: string;
  returnPath: string;
  signUpRole?: "worker" | "clinic";
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
      <Card className="border-gold/30">
        <CardContent className="p-8 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold">
            Members only
          </p>
          <h2 className="mt-3 text-2xl font-medium tracking-[-0.035em] text-navy">{title}</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link href={signInHref(returnPath)} className={cn(buttonVariants({ size: "lg" }))}>
              Sign in
            </Link>
            <Link
              href={signUpHref(returnPath, signUpRole)}
              className={cn(buttonVariants({ size: "lg", variant: "gold" }))}
            >
              Create an account
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
