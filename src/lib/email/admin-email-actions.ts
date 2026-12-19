"use server";

import { authFailure, requireAdmin } from "@/lib/auth/session";
import { explicitSendConfirmed, parseAdminAudienceFilters, parseAdminEmailDraft } from "@/lib/email/core";
import { countAudience, sendAdminCampaign, sendAdminTest } from "@/lib/email/deliver";

export async function countAdminEmailRecipients(
  input: unknown,
): Promise<{ success: true; count: number } | { success: false; error: string }> {
  try {
    await requireAdmin();
    const parsed = parseAdminAudienceFilters(input);
    if (!parsed.ok) return { success: false, error: parsed.error };
    const count = await countAudience(parsed.filters);
    return { success: true, count };
  } catch (err) {
    return authFailure(err);
  }
}

export async function sendAdminWorkerEmail(
  input: unknown,
): Promise<{ success: true; sent: number; failed: number } | { success: false; error: string }> {
  try {
    await requireAdmin();
    const confirm = input && typeof input === "object" ? (input as { confirm?: unknown }).confirm : undefined;
    if (!explicitSendConfirmed(confirm)) {
      return { success: false, error: "Confirm the send before emailing workers." };
    }
    const parsed = parseAdminEmailDraft(input);
    if (!parsed.ok) return { success: false, error: parsed.error };
    const result = await sendAdminCampaign(parsed.draft);
    if (result.unconfigured) return { success: false, error: "Email sending is not configured." };
    if (result.sent === 0 && result.failed === 0) {
      return { success: false, error: "No matching dental professionals to email." };
    }
    if (result.sent === 0) return { success: false, error: "The email provider rejected the send." };
    return { success: true, sent: result.sent, failed: result.failed };
  } catch (err) {
    return authFailure(err);
  }
}

export async function sendAdminTestEmail(
  input: unknown,
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const session = await requireAdmin();
    const parsed = parseAdminEmailDraft(input);
    if (!parsed.ok) return { success: false, error: parsed.error };
    if (!session.email) return { success: false, error: "Your admin account has no email address." };
    const firstName = session.name?.trim().split(/\s+/)[0] || "there";
    const result = await sendAdminTest({ to: session.email, firstName, draft: parsed.draft });
    if (result.unconfigured) return { success: false, error: "Email sending is not configured." };
    if (result.sent === 0) return { success: false, error: "The test email could not be sent." };
    return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}
