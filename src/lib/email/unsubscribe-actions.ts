"use server";

import { redirect } from "next/navigation";
import { resolveScope } from "@/lib/email/core";
import { applyTokenChange } from "@/lib/email/deliver";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function changeSubscription(formData: FormData, mode: "unsubscribe" | "resubscribe"): Promise<void> {
  const rawToken = field(formData, "token");
  const scope = resolveScope(field(formData, "scope"), "all");
  const result = await applyTokenChange(rawToken, scope, mode);
  const tokenQuery = rawToken ? `token=${encodeURIComponent(rawToken)}&` : "";
  if (!result.ok) {
    redirect(`/unsubscribe?${tokenQuery}error=${result.error}`);
  }
  redirect(`/unsubscribe?${tokenQuery}updated=${mode}&scope=${scope}`);
}

export async function unsubscribeWithToken(formData: FormData): Promise<void> {
  await changeSubscription(formData, "unsubscribe");
}

export async function resubscribeWithToken(formData: FormData): Promise<void> {
  await changeSubscription(formData, "resubscribe");
}
