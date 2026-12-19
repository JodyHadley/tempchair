"use server";

import { Resend } from "resend";
import {
  CONTACT_HONEYPOT_FIELD,
  CONTACT_SEND_FAILED,
  CONTACT_UNCONFIGURED,
  deliverContactMessage,
  honeypotTriggered,
  parseContactFormData,
  type ContactEmailPayload,
  type ContactSendResult,
} from "@/lib/email/contact";
import { getClientIp, limit, limitAll, RULES } from "@/lib/security/rate-limit";
import { verifyTurnstileFromForm } from "@/lib/security/turnstile";

export type ContactFormResult =
  | { ok: true }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string>;
      retryAfter?: number;
      code?: "invalid_input" | "captcha_failed" | "rate_limited" | "send_failed";
    };

async function sendContactViaResend(payload: ContactEmailPayload): Promise<ContactSendResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    console.error("RESEND_API_KEY is not set; skipped contact form email.");
    return { ok: false, error: CONTACT_UNCONFIGURED };
  }
  const resend = new Resend(key);
  const result = await resend.emails.send({
    from: payload.from,
    to: payload.to,
    replyTo: payload.replyTo,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  });
  if (result.error) {
    console.error("Contact form Resend error:", result.error.message ?? "unknown error");
    return { ok: false, error: CONTACT_SEND_FAILED };
  }
  return { ok: true };
}

export async function submitContactForm(formData: FormData): Promise<ContactFormResult> {
  const ip = await getClientIp();

  if (honeypotTriggered(formData.get(CONTACT_HONEYPOT_FIELD))) {
    await limit(RULES.contactIp, ip);
    return { ok: true };
  }

  const captcha = await verifyTurnstileFromForm(formData, ip);
  if (captcha === "failed") {
    return { ok: false, code: "captcha_failed", error: "Verification failed. Please try again." };
  }

  const parsed = parseContactFormData(formData);
  if (!parsed.ok) {
    return {
      ok: false,
      code: "invalid_input",
      error: parsed.error,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const rl = await limitAll([
    { rule: RULES.contactIp, value: ip },
    { rule: RULES.contactEmail, value: parsed.data.email },
  ]);
  if (!rl.allowed) {
    const seconds = rl.retryAfter > 0 ? rl.retryAfter : 60;
    return {
      ok: false,
      code: "rate_limited",
      retryAfter: seconds,
      error: `Too many messages were sent. Try again in ${seconds} seconds.`,
    };
  }

  const delivered = await deliverContactMessage(parsed.data, sendContactViaResend);
  if (!delivered.ok) {
    return { ok: false, code: "send_failed", error: delivered.error };
  }
  return { ok: true };
}
