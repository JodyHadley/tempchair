import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { resubscribeWithToken, unsubscribeWithToken } from "@/lib/email/unsubscribe-actions";

function ChoiceForm({
  token,
  scope,
  mode,
  label,
  variant = "outline",
}: {
  token: string;
  scope: "all" | "job_alerts" | "marketing";
  mode: "unsubscribe" | "resubscribe";
  label: string;
  variant?: "outline" | "destructive" | "default";
}) {
  const action = mode === "unsubscribe" ? unsubscribeWithToken : resubscribeWithToken;
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="scope" value={scope} />
      <Button type="submit" variant={variant} className="h-11 w-full">
        {label}
      </Button>
    </form>
  );
}

export function UnsubscribePanel({
  token,
  emailMask,
  jobAlertsOn,
  marketingOn,
  preview,
  message,
  error,
  showJobAlerts = true,
}: {
  token: string;
  emailMask: string;
  jobAlertsOn: boolean;
  marketingOn: boolean;
  preview: boolean;
  message: string | null;
  error: string | null;
  showJobAlerts?: boolean;
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-lg flex-col justify-center bg-neutral px-4 py-16">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-2xl">Email preferences</CardTitle>
          <CardDescription>
            {preview
              ? "Preview of the unsubscribe page. Nothing is changed."
              : `Choices for ${emailMask}. No sign-in required.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {preview ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              This link is from an email preview or a test send. It does not change a subscription.
            </p>
          ) : null}
          {message ? <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">{message}</p> : null}
          {error === "unavailable" ? (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              We could not update your preferences. Please try the link again in a few minutes.
            </p>
          ) : null}
          <div className="rounded-md border px-3 py-2 text-sm">
            {showJobAlerts ? (
              <p>Job-match alerts: <strong>{jobAlertsOn ? "On" : "Off"}</strong></p>
            ) : null}
            <p className={showJobAlerts ? "mt-1" : undefined}>Promotions &amp; news: <strong>{marketingOn ? "On" : "Off"}</strong></p>
          </div>
          <div className="space-y-2">
            {showJobAlerts ? (
              jobAlertsOn ? (
                <ChoiceForm token={token} scope="job_alerts" mode="unsubscribe" label="Unsubscribe from job-match alerts" />
              ) : (
                <ChoiceForm token={token} scope="job_alerts" mode="resubscribe" label="Re-enable job-match alerts" variant="default" />
              )
            ) : null}
            {marketingOn ? (
              <ChoiceForm token={token} scope="marketing" mode="unsubscribe" label="Unsubscribe from promotions" />
            ) : (
              <ChoiceForm token={token} scope="marketing" mode="resubscribe" label="Re-enable promotions" variant="default" />
            )}
            <ChoiceForm
              token={token}
              scope="all"
              mode="unsubscribe"
              label="Unsubscribe from all non-essential emails"
              variant="destructive"
            />
            {(showJobAlerts && !jobAlertsOn) || !marketingOn ? (
              <ChoiceForm token={token} scope="all" mode="resubscribe" label="Re-enable all non-essential emails" variant="default" />
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            Application updates and account messages are separate. A full unsubscribe is remembered even if you delete your account and register again.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
