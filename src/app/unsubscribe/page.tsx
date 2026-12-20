import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UnsubscribePanel } from "@/components/email/unsubscribe-panel";
import { PREVIEW_UNSUBSCRIBE_TOKEN, canonicalizeToken, unsubscribeStatusMessage } from "@/lib/email/core";
import { loadUnsubscribeView } from "@/lib/email/deliver";
import { createMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = createMetadata({
  title: "Email preferences",
  description: "Unsubscribe from TempChair job-match alerts or promotional emails, or turn them back on.",
  path: "/unsubscribe",
  noIndex: true,
});

function firstString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function InvalidLink({ error }: { error: string }) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-lg flex-col justify-center bg-neutral px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Email preferences</CardTitle>
          <CardDescription>This unsubscribe link does not match an account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          {error === "unavailable" ? (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">
              We could not look up that link. Please try again in a few minutes.
            </p>
          ) : (
            <p>The link is missing or no longer matches a TempChair account.</p>
          )}
          <p>
            If you still have a TempChair account,{" "}
            <Link href="/sign-in" className="font-medium text-primary hover:underline">sign in</Link>{" "}
            and open Settings, then Email Preferences.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const tokenRaw = firstString(params.token).trim();
  const message = unsubscribeStatusMessage(firstString(params.updated), firstString(params.scope));
  const error = firstString(params.error);

  if (tokenRaw === PREVIEW_UNSUBSCRIBE_TOKEN) {
    return (
      <UnsubscribePanel
        token={PREVIEW_UNSUBSCRIBE_TOKEN}
        emailMask="a***@example.com"
        jobAlertsOn
        marketingOn={false}
        preview
        message={message}
        error={error || null}
      />
    );
  }

  const token = canonicalizeToken(tokenRaw);
  if (!token) return <InvalidLink error={error} />;

  let view: Awaited<ReturnType<typeof loadUnsubscribeView>> = null;
  try {
    view = await loadUnsubscribeView(token);
  } catch (err) {
    console.error("Unsubscribe lookup failed:", err instanceof Error ? err.message : err);
    return <InvalidLink error="unavailable" />;
  }
  if (!view) return <InvalidLink error={error} />;

  const fullyBlocked = view.suppressed || view.unsubscribedAt !== null;
  return (
    <UnsubscribePanel
      token={view.token}
      emailMask={view.emailMask}
      jobAlertsOn={view.jobAlertsOptIn && !fullyBlocked}
      marketingOn={view.marketingOptIn && !fullyBlocked}
      preview={false}
      message={message}
      error={error || null}
      showJobAlerts={view.recipientKind !== "clinic"}
    />
  );
}
