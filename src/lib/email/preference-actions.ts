"use server";

import { revalidatePath } from "next/cache";
import { authFailure, requireClinic, requireWorker } from "@/lib/auth/session";
import { saveClinicPreferences, saveWorkerPreferences } from "@/lib/email/deliver";

export async function updateWorkerEmailPreferences(input: {
  jobAlertsOptIn: boolean;
  marketingOptIn: boolean;
}): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const session = await requireWorker();
    const saved = await saveWorkerPreferences(session.profileId, {
      jobAlertsOptIn: input.jobAlertsOptIn === true,
      marketingOptIn: input.marketingOptIn === true,
    });
    if (!saved.ok) return { success: false, error: saved.error };
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}

export async function updateClinicEmailPreferences(input: {
  marketingOptIn: boolean;
}): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const session = await requireClinic();
    const saved = await saveClinicPreferences(session.profileId, {
      marketingOptIn: input.marketingOptIn === true,
    });
    if (!saved.ok) return { success: false, error: saved.error };
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return authFailure(err);
  }
}
