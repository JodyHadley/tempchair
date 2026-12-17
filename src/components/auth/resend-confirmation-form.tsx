"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resendConfirmation } from "@/lib/db/auth-actions";
import { TurnstileField } from "./turnstile-field";
import { useCountdown } from "./use-seconds-remaining";

const RESEND_COOLDOWN_SECONDS = 60;

export function ResendConfirmationForm({
  defaultEmail = "",
  includeEmailField = false,
  idPrefix = "resend",
}: {
  defaultEmail?: string;
  includeEmailField?: boolean;
  idPrefix?: string;
}) {
  const [pending, setPending] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [cooldown, setCooldown] = useState<{ token: number; seconds: number } | null>(null);
  const [liveMessage, setLiveMessage] = useState("");
  const [finishedToken, setFinishedToken] = useState<number | null>(null);
  const remaining = useCountdown(cooldown?.seconds ?? null, cooldown?.token ?? 0);
  const emailId = `${idPrefix}-email`;

  if (cooldown && remaining === 0 && finishedToken !== cooldown.token) {
    setFinishedToken(cooldown.token);
    setLiveMessage("You can resend the confirmation email.");
  }

  const locked = remaining > 0;

  async function handleResend(formData: FormData) {
    setPending(true);
    try {
      const result = await resendConfirmation(formData);
      if (result.ok) {
        setLiveMessage(
          `We sent another confirmation email. You can request another in ${RESEND_COOLDOWN_SECONDS} seconds.`,
        );
        setCooldown({ token: Date.now(), seconds: RESEND_COOLDOWN_SECONDS });
        setTurnstileReset((key) => key + 1);
        return;
      }
      if (result.code === "captcha_failed") {
        setLiveMessage("Verification failed. Please try again.");
        setTurnstileReset((key) => key + 1);
        return;
      }
      const seconds = result.retryAfter && result.retryAfter > 0 ? result.retryAfter : RESEND_COOLDOWN_SECONDS;
      setLiveMessage(`Too many confirmation emails were requested. Try again in ${seconds} seconds.`);
      setCooldown({ token: Date.now(), seconds });
      setTurnstileReset((key) => key + 1);
    } finally {
      setPending(false);
    }
  }

  return (
    <form action={handleResend} className="space-y-4 text-left">
      <p role="status" aria-live="polite" aria-atomic="true" className="text-sm text-muted-foreground">
        {liveMessage}
      </p>
      {includeEmailField ? (
        <div className="space-y-2">
          <Label htmlFor={emailId}>Email</Label>
          <Input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={defaultEmail}
            required
            className="h-11"
          />
        </div>
      ) : defaultEmail ? (
        <input type="hidden" name="email" value={defaultEmail} />
      ) : null}
      <TurnstileField resetKey={turnstileReset} />
      <Button
        type="submit"
        className="h-11 min-h-11 w-full"
        disabled={pending || locked}
        aria-label="Resend confirmation"
      >
        <span aria-hidden="true">
          {pending ? "Sending..." : locked ? `Resend in ${remaining}s` : "Resend confirmation"}
        </span>
      </Button>
    </form>
  );
}
