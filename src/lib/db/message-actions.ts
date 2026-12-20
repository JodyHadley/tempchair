"use server";

import { prisma } from "./prisma";
import { revalidatePath } from "next/cache";
import { Resend } from "resend";
import {
  AuthError,
  authFailure,
  requireClinic,
  requireSession,
  requireWorker,
} from "@/lib/auth/session";
import { escapeHtml } from "@/lib/escape-html";
import { emailLogoHtml } from "@/lib/email/logo";
import { emailReplyTo } from "@/lib/email/core";
import { featureDisabledResult, isFeatureEnabled } from "@/lib/feature-flags/store";

export async function sendMessage(data: {
  applicationId: string;
  senderRole: "worker" | "clinic";
  senderName: string;
  content: string;
  senderId: string;
}) {
  try {
    const disabled = await featureDisabledResult("messages");
    if (disabled) return disabled;

    const session = await requireSession();

    // Session must match claimed sender identity
    if (session.role === "worker") {
      await requireWorker(data.senderId);
      if (data.senderRole !== "worker") {
        return { success: false, error: "Access denied." };
      }
    } else if (session.role === "clinic") {
      await requireClinic(data.senderId);
      if (data.senderRole !== "clinic") {
        return { success: false, error: "Access denied." };
      }
    } else {
      return { success: false, error: "Access denied." };
    }

    const app = await prisma.application.findUnique({
      where: { id: data.applicationId },
      include: { job: true },
    });

    if (!app) return { success: false, error: "Application not found." };

    if (session.role === "worker" && app.workerId !== session.profileId) {
      return { success: false, error: "Access denied." };
    }
    if (session.role === "clinic" && app.job.clinicId !== session.profileId) {
      return { success: false, error: "Access denied." };
    }

    if (data.content.trim().length === 0) {
      return { success: false, error: "Message cannot be empty." };
    }

    // Always derive sender name from DB — never trust client
    let senderName = data.senderName;
    if (session.role === "worker" && session.profileId) {
      const w = await prisma.workerProfile.findUnique({
        where: { id: session.profileId },
        select: { firstName: true, lastName: true },
      });
      if (w) senderName = `${w.firstName} ${w.lastName}`;
    } else if (session.role === "clinic" && session.profileId) {
      const c = await prisma.clinicProfile.findUnique({
        where: { id: session.profileId },
        select: { name: true },
      });
      if (c) senderName = c.name;
    }

    await prisma.message.create({
      data: {
        applicationId: data.applicationId,
        senderRole: session.role,
        senderName,
        content: data.content.trim(),
      },
    });

    try {
      let recipientEmail: string | null = null;
      const jobTitle = app.job?.title || "a position";

      if (session.role === "worker") {
        const clinic = await prisma.clinicProfile.findUnique({
          where: { id: app.job.clinicId },
          select: { email: true, name: true },
        });
        if (clinic?.email) {
          recipientEmail = clinic.email;
        }
      } else {
        const worker = await prisma.workerProfile.findUnique({
          where: { id: app.workerId },
          select: { email: true, firstName: true },
        });
        if (worker?.email) {
          recipientEmail = worker.email;
        }
      }

      if (recipientEmail && process.env.RESEND_API_KEY) {
        const resend = new Resend(process.env.RESEND_API_KEY);
        await resend.emails.send({
          from: "TempChair <noreply@notifications.tempchair.com>",
          to: recipientEmail,
          replyTo: emailReplyTo(),
          subject: `New message from ${senderName} — TempChair`,
          html: `
          <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
            ${emailLogoHtml()}
            <h2 style="color: #1a7a6d; margin-bottom: 4px;">New Message on TempChair</h2>
            <p style="color: #666; margin-top: 0;">Regarding: <strong>${escapeHtml(jobTitle)}</strong></p>
            <div style="background: #f5f5f5; border-radius: 8px; padding: 16px; margin: 16px 0;">
              <p style="margin: 0 0 4px 0; font-size: 13px; color: #888;">${escapeHtml(senderName)} wrote:</p>
              <p style="margin: 0; font-size: 15px;">${escapeHtml(data.content.trim())}</p>
            </div>
            <a href="https://tempchair.com/dashboard?tab=messages" style="display: inline-block; background: #1a7a6d; color: white; padding: 10px 24px; border-radius: 6px; text-decoration: none; font-weight: 500;">View & Reply on TempChair</a>
            <p style="color: #999; font-size: 12px; margin-top: 24px;">You received this because you have an active application on TempChair.</p>
          </div>
        `,
        });
      }
    } catch (emailError) {
      console.error("Email notification failed:", emailError);
    }

    revalidatePath("/dashboard");
    return { success: true as const };
  } catch (err) {
    return authFailure(err);
  }
}

export async function getMessagesForApplication(applicationId: string) {
  try {
    if (!(await isFeatureEnabled("messages"))) return [];
    const session = await requireSession();
    const app = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { job: { select: { clinicId: true } } },
    });
    if (!app) return [];

    const allowed =
      session.isAdmin ||
      (session.role === "worker" && app.workerId === session.profileId) ||
      (session.role === "clinic" && app.job.clinicId === session.profileId);

    if (!allowed) throw new AuthError("Access denied.");

    return prisma.message.findMany({
      where: { applicationId },
      orderBy: { createdAt: "asc" },
    });
  } catch (err) {
    if (err instanceof AuthError) return [];
    throw err;
  }
}

export async function markMessagesAsRead(
  applicationId: string,
  readerRole: "worker" | "clinic",
) {
  try {
    if (!(await isFeatureEnabled("messages"))) return;

    const session = await requireSession();
    if (session.role !== readerRole && !session.isAdmin) {
      throw new AuthError("Access denied.");
    }

    const app = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { job: { select: { clinicId: true } } },
    });
    if (!app) return;

    const allowed =
      (session.role === "worker" && app.workerId === session.profileId) ||
      (session.role === "clinic" && app.job.clinicId === session.profileId) ||
      session.isAdmin;
    if (!allowed) throw new AuthError("Access denied.");

    const oppositeRole = readerRole === "worker" ? "clinic" : "worker";
    await prisma.message.updateMany({
      where: {
        applicationId,
        senderRole: oppositeRole,
        readAt: null,
      },
      data: { readAt: new Date() },
    });
  } catch (err) {
    if (err instanceof AuthError) return;
    throw err;
  }
}

export async function getUnreadMessageCount(
  userId: string,
  userRole: "worker" | "clinic",
) {
  try {
    if (!(await isFeatureEnabled("messages"))) return 0;
    if (userRole === "worker") {
      await requireWorker(userId);
      return prisma.message.count({
        where: {
          senderRole: "clinic",
          readAt: null,
          application: { workerId: userId },
        },
      });
    }

    await requireClinic(userId);
    return prisma.message.count({
      where: {
        senderRole: "worker",
        readAt: null,
        application: { job: { clinicId: userId } },
      },
    });
  } catch {
    return 0;
  }
}

export type MessageThreadSummary = {
  applicationId: string;
  jobTitle: string;
  jobDates: string;
  otherName: string;
  otherInitials: string;
  applicationStatus: string;
  lastMessage: {
    content: string;
    senderRole: string;
    senderName: string;
    createdAt: Date;
  } | null;
  unreadCount: number;
  messageCount: number;
};

export async function getMessageInbox(
  userId: string,
  userRole: "worker" | "clinic",
): Promise<MessageThreadSummary[]> {
  try {
    if (!(await isFeatureEnabled("messages"))) return [];
    if (userRole === "worker") {
      await requireWorker(userId);
    } else {
      await requireClinic(userId);
    }

    const applications =
      userRole === "worker"
        ? await prisma.application.findMany({
            where: {
              workerId: userId,
              status: { in: ["pending", "accepted"] },
            },
            include: {
              job: {
                include: { clinic: { select: { name: true, initials: true } } },
              },
              messages: { orderBy: { createdAt: "desc" } },
            },
            orderBy: { updatedAt: "desc" },
          })
        : await prisma.application.findMany({
            where: {
              job: { clinicId: userId },
              status: { in: ["pending", "accepted"] },
            },
            include: {
              job: true,
              worker: {
                select: { firstName: true, lastName: true, initials: true },
              },
              messages: { orderBy: { createdAt: "desc" } },
            },
            orderBy: { updatedAt: "desc" },
          });

    const threads: MessageThreadSummary[] = applications.map((app) => {
      const oppositeRole = userRole === "worker" ? "clinic" : "worker";
      const unreadCount = app.messages.filter(
        (m) => m.senderRole === oppositeRole && !m.readAt,
      ).length;
      const last = app.messages[0] ?? null;

      if (userRole === "worker") {
        const clinic = (
          app as {
            job: {
              title: string;
              dates: string;
              clinic: { name: string; initials: string };
            };
          }
        ).job.clinic;
        return {
          applicationId: app.id,
          jobTitle: app.job.title,
          jobDates: app.job.dates,
          otherName: clinic.name,
          otherInitials: clinic.initials,
          applicationStatus: app.status,
          lastMessage: last
            ? {
                content: last.content,
                senderRole: last.senderRole,
                senderName: last.senderName,
                createdAt: last.createdAt,
              }
            : null,
          unreadCount,
          messageCount: app.messages.length,
        };
      }

      const worker = (
        app as {
          worker: { firstName: string; lastName: string; initials: string };
        }
      ).worker;
      return {
        applicationId: app.id,
        jobTitle: app.job.title,
        jobDates: app.job.dates,
        otherName: `${worker.firstName} ${worker.lastName}`,
        otherInitials: worker.initials,
        applicationStatus: app.status,
        lastMessage: last
          ? {
              content: last.content,
              senderRole: last.senderRole,
              senderName: last.senderName,
              createdAt: last.createdAt,
            }
          : null,
        unreadCount,
        messageCount: app.messages.length,
      };
    });

    threads.sort((a, b) => {
      if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
      if (b.unreadCount > 0 && a.unreadCount === 0) return 1;
      const aTime = a.lastMessage?.createdAt?.getTime() ?? 0;
      const bTime = b.lastMessage?.createdAt?.getTime() ?? 0;
      return bTime - aTime;
    });

    return threads;
  } catch {
    return [];
  }
}
