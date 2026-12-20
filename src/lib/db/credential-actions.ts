"use server";

import { prisma } from "./prisma";
import { CredentialType } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import {
  AuthError,
  authFailure,
  requireAdmin,
  requireSession,
  requireWorker,
} from "@/lib/auth/session";
import { validateCredentialFile } from "@/lib/uploads/credential-file";
import { featureDisabledResult, isFeatureEnabled } from "@/lib/feature-flags/store";

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

/** Resolve storage object path from DB value (path or legacy public URL). */
function resolveCredentialStoragePath(fileUrl: string | null | undefined): string | null {
  if (!fileUrl) return null;
  if (!fileUrl.includes("://")) return fileUrl;
  const marker = "/credentials/";
  const idx = fileUrl.indexOf(marker);
  if (idx === -1) return null;
  return fileUrl.slice(idx + marker.length).split("?")[0] || null;
}

async function createSignedCredentialUrl(storagePath: string, expiresIn = 60 * 10) {
  const supabase = getAdminClient();
  const { data, error } = await supabase.storage
    .from("credentials")
    .createSignedUrl(storagePath, expiresIn);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Failed to create signed URL");
  }
  return data.signedUrl;
}

export async function addCredential(data: {
  workerId: string;
  type: string;
  name: string;
  number?: string;
  issuedBy?: string;
  expiresAt?: string;
}) {
  try {
    await requireWorker(data.workerId);
    const disabled = await featureDisabledResult("credentials");
    if (disabled) return disabled;

    if (!(Object.values(CredentialType) as string[]).includes(data.type)) {
      return { success: false as const, error: "Invalid credential type." };
    }

    await prisma.credential.create({
      data: {
        workerId: data.workerId,
        type: data.type as CredentialType,
        name: data.name,
        number: data.number || null,
        issuedBy: data.issuedBy || null,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      },
    });

    revalidatePath("/dashboard");
    return { success: true as const };
  } catch (err) {
    return authFailure(err);
  }
}

export async function updateCredential(
  credentialId: string,
  workerId: string,
  data: {
    name: string;
    number?: string;
    issuedBy?: string;
    expiresAt?: string;
  },
) {
  try {
    await requireWorker(workerId);
    const disabled = await featureDisabledResult("credentials");
    if (disabled) return disabled;

    const cred = await prisma.credential.findUnique({ where: { id: credentialId } });
    if (!cred || cred.workerId !== workerId) {
      return { success: false as const, error: "Credential not found." };
    }

    await prisma.credential.update({
      where: { id: credentialId },
      data: {
        name: data.name,
        number: data.number || null,
        issuedBy: data.issuedBy || null,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      },
    });

    revalidatePath("/dashboard");
    return { success: true as const };
  } catch (err) {
    return authFailure(err);
  }
}

export async function deleteCredential(credentialId: string, workerId: string) {
  try {
    await requireWorker(workerId);
    const disabled = await featureDisabledResult("credentials");
    if (disabled) return disabled;

    const cred = await prisma.credential.findUnique({ where: { id: credentialId } });
    if (!cred || cred.workerId !== workerId) {
      return { success: false as const, error: "Credential not found." };
    }

    const path = resolveCredentialStoragePath(cred.fileUrl);
    if (path) {
      const supabase = getAdminClient();
      await supabase.storage.from("credentials").remove([path]);
    }

    await prisma.credential.delete({ where: { id: credentialId } });

    revalidatePath("/dashboard");
    return { success: true as const };
  } catch (err) {
    return authFailure(err);
  }
}

export async function uploadCredentialFile(
  credentialId: string,
  workerId: string,
  formData: FormData,
) {
  try {
    await requireWorker(workerId);
    const disabled = await featureDisabledResult("credentials");
    if (disabled) return disabled;

    const cred = await prisma.credential.findUnique({ where: { id: credentialId } });
    if (!cred || cred.workerId !== workerId) {
      return { success: false as const, error: "Credential not found." };
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { success: false as const, error: "No file provided." };
    }

    const validated = await validateCredentialFile(file);
    if (!validated.ok) {
      return { success: false as const, error: validated.error };
    }

    const supabase = getAdminClient();
    const path = `${workerId}/${credentialId}.${validated.extension}`;

    const oldPath = resolveCredentialStoragePath(cred.fileUrl);
    if (oldPath && oldPath !== path) {
      await supabase.storage.from("credentials").remove([oldPath]);
    }

    const { error } = await supabase.storage
      .from("credentials")
      .upload(path, file, {
        upsert: true,
        contentType: validated.mime,
      });

    if (error) {
      return { success: false as const, error: "File upload failed: " + error.message };
    }

    // Store storage path only — never a permanent public URL
    await prisma.credential.update({
      where: { id: credentialId },
      data: {
        fileUrl: path,
        fileName: file.name,
      },
    });

    revalidatePath("/dashboard");
    return { success: true as const };
  } catch (err) {
    return authFailure(err);
  }
}

export async function getWorkerCredentials(workerId: string) {
  try {
    const session = await requireSession();
    if (!session.isAdmin && !(await isFeatureEnabled("credentials"))) {
      return [];
    }
    if (session.isAdmin) {
      // admins may inspect
    } else if (session.role === "worker") {
      await requireWorker(workerId);
    } else if (session.role === "clinic") {
      // clinic may only see credentials for accepted workers
      const accepted = await prisma.application.findFirst({
        where: {
          workerId,
          status: "accepted",
          job: { clinicId: session.profileId! },
        },
      });
      if (!accepted) throw new AuthError("Access denied.");
    } else {
      throw new AuthError("Access denied.");
    }

    return prisma.credential.findMany({
      where: { workerId },
      orderBy: { createdAt: "desc" },
    });
  } catch (err) {
    if (err instanceof AuthError) return [];
    throw err;
  }
}

/**
 * Returns a short-lived signed URL for a credential document.
 * Authorization is derived from the signed-in session (not client-supplied role).
 */
export async function getCredentialDownloadUrl(credentialId: string) {
  try {
    const session = await requireSession();
    if (!session.isAdmin && !(await isFeatureEnabled("credentials"))) {
      return { success: false as const, error: "Credentials is currently turned off." };
    }

    const cred = await prisma.credential.findUnique({
      where: { id: credentialId },
      select: { id: true, workerId: true, fileUrl: true },
    });

    if (!cred) return { success: false as const, error: "File not found." };

    const storagePath = resolveCredentialStoragePath(cred.fileUrl);
    if (!storagePath) return { success: false as const, error: "File not found." };

    let allowed = false;

    if (session.isAdmin) {
      allowed = true;
    } else if (session.role === "worker" && session.profileId === cred.workerId) {
      allowed = true;
    } else if (session.role === "clinic" && session.profileId) {
      const acceptedApp = await prisma.application.findFirst({
        where: {
          workerId: cred.workerId,
          status: "accepted",
          job: { clinicId: session.profileId },
        },
      });
      allowed = Boolean(acceptedApp);
    }

    if (!allowed) {
      return { success: false as const, error: "Access denied." };
    }

    const url = await createSignedCredentialUrl(storagePath);
    return { success: true as const, url };
  } catch (err) {
    return authFailure(err);
  }
}

/** Admin helper: sign a pending credential file for review UI. */
export async function getAdminCredentialDownloadUrl(credentialId: string) {
  try {
    await requireAdmin();
    const cred = await prisma.credential.findUnique({
      where: { id: credentialId },
      select: { fileUrl: true },
    });
    const storagePath = resolveCredentialStoragePath(cred?.fileUrl);
    if (!storagePath) return { success: false as const, error: "File not found." };
    const url = await createSignedCredentialUrl(storagePath);
    return { success: true as const, url };
  } catch (err) {
    return authFailure(err);
  }
}
