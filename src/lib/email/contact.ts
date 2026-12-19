import { EMAIL_RE } from "@/lib/auth/signup-validation";
import { escapeHtml } from "@/lib/escape-html";
import { contactInboxAddress, marketingFromAddress } from "@/lib/email/core";

export const CONTACT_HONEYPOT_FIELD = "company";

export const CONTACT_LIMITS = {
  name: 100,
  email: 254,
  subject: 200,
  message: 8000,
} as const;

export type ContactFormFields = {
  name: string;
  email: string;
  subject: string;
  message: string;
};

export type ContactValidation =
  | { ok: true; data: ContactFormFields }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

export type ContactEmailPayload = {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  html: string;
  text: string;
};

export type ContactSendResult = { ok: true } | { ok: false; error: string };

export type ContactSender = (payload: ContactEmailPayload) => Promise<ContactSendResult>;

export const CONTACT_SEND_FAILED =
  "Could not send your message. Please try again or email us directly.";
export const CONTACT_UNCONFIGURED =
  "Email sending is not configured. Please email us directly.";

function readField(input: unknown, key: string): string {
  if (!input || typeof input !== "object") return "";
  const value = (input as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

function singleLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function honeypotTriggered(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseContactInput(input: unknown): ContactValidation {
  const fieldErrors: Record<string, string> = {};
  const name = singleLine(readField(input, "name"));
  const email = singleLine(readField(input, "email")).toLowerCase();
  const subject = singleLine(readField(input, "subject"));
  const message = readField(input, "message").replace(/\r\n/g, "\n").trim();

  if (!name) fieldErrors.name = "Name is required.";
  else if (name.length > CONTACT_LIMITS.name) {
    fieldErrors.name = `Name must be ${CONTACT_LIMITS.name} characters or fewer.`;
  }

  if (!email || !EMAIL_RE.test(email)) fieldErrors.email = "Enter a valid email address.";
  else if (email.length > CONTACT_LIMITS.email) {
    fieldErrors.email = `Email must be ${CONTACT_LIMITS.email} characters or fewer.`;
  }

  if (!subject) fieldErrors.subject = "Subject is required.";
  else if (subject.length > CONTACT_LIMITS.subject) {
    fieldErrors.subject = `Subject must be ${CONTACT_LIMITS.subject} characters or fewer.`;
  }

  if (!message) fieldErrors.message = "Message is required.";
  else if (message.length > CONTACT_LIMITS.message) {
    fieldErrors.message = "Message must be 8,000 characters or fewer.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "Check the highlighted fields and try again.", fieldErrors };
  }
  return { ok: true, data: { name, email, subject, message } };
}

export function parseContactFormData(formData: FormData): ContactValidation {
  return parseContactInput({
    name: formData.get("name"),
    email: formData.get("email"),
    subject: formData.get("subject"),
    message: formData.get("message"),
  });
}

export function buildContactEmail(data: ContactFormFields): ContactEmailPayload {
  const name = escapeHtml(data.name);
  const email = escapeHtml(data.email);
  const subject = escapeHtml(data.subject);
  const messageHtml = escapeHtml(data.message).replace(/\n/g, "<br>");
  const inbox = contactInboxAddress();

  return {
    from: marketingFromAddress(),
    to: inbox,
    replyTo: data.email,
    subject: `Contact form: ${data.subject}`,
    html: `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;color:#1f2933;">
  <h2 style="margin-bottom:8px;">New contact form message</h2>
  <p style="margin:0 0 8px 0;"><strong>Name:</strong> ${name}</p>
  <p style="margin:0 0 8px 0;"><strong>Email:</strong> ${email}</p>
  <p style="margin:0 0 16px 0;"><strong>Subject:</strong> ${subject}</p>
  <div style="background:#f5f5f5;border-radius:8px;padding:16px;">${messageHtml}</div>
</div>`,
    text: `New contact form message\n\nName: ${data.name}\nEmail: ${data.email}\nSubject: ${data.subject}\n\n${data.message}\n`,
  };
}

export async function deliverContactMessage(
  data: ContactFormFields,
  send: ContactSender,
): Promise<ContactSendResult> {
  const payload = buildContactEmail(data);
  try {
    const result = await send(payload);
    if (!result.ok) {
      return { ok: false, error: result.error || CONTACT_SEND_FAILED };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: CONTACT_SEND_FAILED };
  }
}
