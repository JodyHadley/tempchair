import type { ChangeEvent } from "react";

export function EmailConsentFields({
  jobAlertsChecked,
  marketingChecked,
  onJobAlertsChange,
  onMarketingChange,
  includeJobAlerts = true,
}: {
  jobAlertsChecked?: boolean;
  marketingChecked?: boolean;
  onJobAlertsChange?: (checked: boolean) => void;
  onMarketingChange?: (checked: boolean) => void;
  includeJobAlerts?: boolean;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-foreground">Email (optional)</legend>
      <p className="text-xs text-muted-foreground">
        You can change this anytime in Email Preferences, or use the unsubscribe link in any email.
      </p>
      {includeJobAlerts ? (
      <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
        <input
          type="checkbox"
          name="jobAlertsOptIn"
          className="mt-0.5 size-4 accent-primary"
          {...(typeof onJobAlertsChange === "function"
            ? { checked: jobAlertsChecked, onChange: (event: ChangeEvent<HTMLInputElement>) => onJobAlertsChange?.(event.target.checked) }
            : { defaultChecked: true })}
        />
        <span>
          <span className="font-medium text-foreground">Job-match alerts</span>
          <span className="mt-0.5 block text-muted-foreground">Email me when new dental jobs match my profile</span>
        </span>
      </label>
      ) : null}
      <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
        <input
          type="checkbox"
          name="marketingOptIn"
          className="mt-0.5 size-4 accent-primary"
          {...(typeof onMarketingChange === "function"
            ? { checked: marketingChecked, onChange: (event: ChangeEvent<HTMLInputElement>) => onMarketingChange?.(event.target.checked) }
            : { defaultChecked: false })}
        />
        <span>
          <span className="font-medium text-foreground">Site promotions &amp; news</span>
          <span className="mt-0.5 block text-muted-foreground">Email me TempChair tips, updates, and promotions</span>
        </span>
      </label>
    </fieldset>
  );
}
