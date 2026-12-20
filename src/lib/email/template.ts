import type { EmailScope } from "@/lib/email/core";
import { emailLogoHtml } from "@/lib/email/logo";
import { escapeHtml } from "@/lib/escape-html";

export type BuiltEmail = {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
};

export function complianceHeaders(siteUrl: string, token: string, scope: EmailScope): Record<string, string> {
  const url = unsubscribeLink(siteUrl, token, scope);
  return {
    "List-Unsubscribe": `<${url}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export function unsubscribeLink(siteUrl: string, token: string, scope: EmailScope): string {
  const base = siteUrl.replace(/\/$/, "");
  return `${base}/unsubscribe?token=${encodeURIComponent(token)}&scope=${scope}`;
}

export function preferencesLink(siteUrl: string): string {
  return `${siteUrl.replace(/\/$/, "")}/dashboard?tab=settings`;
}

export function specialtyLabel(specialty: "Hygienist" | "Assistant" | "Dentist"): string {
  if (specialty === "Hygienist") return "Dental Hygienist";
  if (specialty === "Assistant") return "Dental Assistant";
  return "Dentist";
}

function greetingName(firstName: string): string {
  const cleaned = firstName.replace(/[\r\n]+/g, " ").trim();
  return cleaned || "there";
}

function plainTextToHtml(value: string): string {
  return escapeHtml(value).replace(/\n/g, "<br>");
}

function snippet(value: string, max = 360): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  return cleaned.slice(0, max - 1).trimEnd() + "…";
}

function shell(input: {
  siteUrl: string;
  physicalAddress: string;
  token: string;
  scope: EmailScope;
  reasonLine: string;
  preheader: string;
  bodyHtml: string;
  bodyText: string;
  testBanner: boolean;
}): { html: string; text: string } {
  const unsubUrl = unsubscribeLink(input.siteUrl, input.token, input.scope);
  const prefsUrl = preferencesLink(input.siteUrl);
  const address = escapeHtml(input.physicalAddress);
  const reason = escapeHtml(input.reasonLine);
  const banner = input.testBanner
    ? `<p style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:10px 12px;font-size:13px;color:#9a3412;">This is a test sent only to you. Recipients did not receive it.</p>`
    : "";
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;color:#1f2933;">
    <div style="display:none;max-height:0;overflow:hidden;color:transparent;">${escapeHtml(input.preheader)}</div>
    ${emailLogoHtml()}
    ${banner}
    ${input.bodyHtml}
    <p style="color:#6b7280;font-size:12px;line-height:1.6;margin-top:28px;border-top:1px solid #e5e7eb;padding-top:16px;">
      ${address}<br>
      ${reason}<br>
      <a href="${escapeHtml(unsubUrl)}" style="color:#1a7a6d;">Unsubscribe</a>
      &nbsp;·&nbsp;
      <a href="${escapeHtml(prefsUrl)}" style="color:#1a7a6d;">Email preferences</a>
    </p>
  </div>`;
  const text = [
    input.testBanner ? "This is a test sent only to you. Recipients did not receive it." : "",
    input.bodyText.trim(),
    "",
    input.physicalAddress,
    input.reasonLine,
    `Unsubscribe: ${unsubUrl}`,
    `Email preferences: ${prefsUrl}`,
  ]
    .filter((line, index) => line !== "" || index > 0)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  return { html, text };
}

export function buildJobAlertEmail(input: {
  siteUrl: string;
  physicalAddress: string;
  token: string;
  firstName: string;
  jobTitle: string;
  specialty: "Hygienist" | "Assistant" | "Dentist";
  clinicName: string;
  clinicLocation: string;
  dates: string;
  hours: string;
  rate: string;
  description: string;
}): BuiltEmail {
  const name = greetingName(input.firstName);
  const title = input.jobTitle.trim() || "New shift";
  const where = input.clinicLocation.trim() || "your area";
  const subject = `New ${specialtyLabel(input.specialty)} shift in ${where}: ${title}`;
  const reasonLine = "You are receiving this because you opted in to TempChair job-match alerts.";
  const description = snippet(input.description);
  const jobsUrl = `${input.siteUrl.replace(/\/$/, "")}/jobs`;
  const bodyHtml = `
    <h2 style="color:#1a7a6d;margin:0 0 8px;">A new shift matches your profile</h2>
    <p style="margin:0 0 12px;color:#374151;">Hi ${escapeHtml(name)}, ${escapeHtml(input.clinicName || "A clinic")} posted a ${escapeHtml(specialtyLabel(input.specialty).toLowerCase())} shift${input.clinicLocation.trim() ? ` in ${escapeHtml(input.clinicLocation.trim())}` : ""}.</p>
    <div style="background:#f5f5f5;border-radius:8px;padding:16px;margin:16px 0;">
      <p style="margin:0 0 6px;font-weight:600;">${escapeHtml(title)}</p>
      <p style="margin:0;font-size:13px;color:#4b5563;">${escapeHtml(input.clinicName)}</p>
      <p style="margin:4px 0 0;font-size:13px;color:#4b5563;">${escapeHtml([input.clinicLocation, input.dates, input.hours].filter(Boolean).join(" · "))}</p>
      <p style="margin:8px 0 0;font-size:13px;color:#1a7a6d;font-weight:600;">${escapeHtml(input.rate)}</p>
      ${description ? `<p style="margin:10px 0 0;font-size:14px;color:#374151;">${escapeHtml(description)}</p>` : ""}
    </div>
    <a href="${escapeHtml(jobsUrl)}" style="display:inline-block;background:#1a7a6d;color:#ffffff;padding:10px 24px;border-radius:6px;text-decoration:none;font-weight:500;">View open shifts</a>
  `;
  const bodyText = [
    `Hi ${name},`,
    "",
    `${input.clinicName || "A clinic"} posted a ${specialtyLabel(input.specialty).toLowerCase()} shift${input.clinicLocation.trim() ? ` in ${input.clinicLocation.trim()}` : ""}.`,
    title,
    [input.clinicLocation, input.dates, input.hours, input.rate].filter(Boolean).join(" · "),
    description,
    "",
    `View open shifts: ${jobsUrl}`,
  ]
    .filter(Boolean)
    .join("\n");
  const wrapped = shell({
    siteUrl: input.siteUrl,
    physicalAddress: input.physicalAddress,
    token: input.token,
    scope: "job_alerts",
    reasonLine,
    preheader: `${title} · ${where}`,
    bodyHtml,
    bodyText,
    testBanner: false,
  });
  return {
    subject,
    html: wrapped.html,
    text: wrapped.text,
    headers: complianceHeaders(input.siteUrl, input.token, "job_alerts"),
  };
}

export function buildPromotionalEmail(input: {
  siteUrl: string;
  physicalAddress: string;
  token: string;
  scope: EmailScope;
  firstName: string;
  subject: string;
  message: string;
  kind: "promotion" | "job_spotlight";
  testBanner?: boolean;
}): BuiltEmail {
  const name = greetingName(input.firstName);
  const subject = input.subject.replace(/[\r\n]+/g, " ").trim();
  const heading = input.kind === "job_spotlight" ? "A shift worth a look" : "News from TempChair";
  const reasonLine =
    input.scope === "job_alerts"
      ? "You are receiving this because you opted in to TempChair job-match alerts."
      : "You are receiving this because you opted in to TempChair tips, updates, and promotions.";
  const scope: EmailScope = input.scope === "job_alerts" ? "job_alerts" : "marketing";
  const bodyHtml = `
    <h2 style="color:#1a7a6d;margin:0 0 8px;">${escapeHtml(heading)}</h2>
    <p style="margin:0 0 12px;color:#374151;">Hi ${escapeHtml(name)},</p>
    <div style="font-size:15px;line-height:1.55;color:#1f2933;">${plainTextToHtml(input.message)}</div>
  `;
  const bodyText = [`Hi ${name},`, "", input.message.trim()].join("\n");
  const wrapped = shell({
    siteUrl: input.siteUrl,
    physicalAddress: input.physicalAddress,
    token: input.token,
    scope,
    reasonLine,
    preheader: subject,
    bodyHtml,
    bodyText,
    testBanner: input.testBanner === true,
  });
  return {
    subject: input.testBanner ? `[Test] ${subject}` : subject,
    html: wrapped.html,
    text: wrapped.text,
    headers: complianceHeaders(input.siteUrl, input.token, scope),
  };
}
