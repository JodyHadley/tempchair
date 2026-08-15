"use client";

import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { EmptyState } from "./empty-state";
import { MessageThread } from "./message-thread";
import { MessageSquare } from "lucide-react";

export type InboxThread = {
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
    createdAt: Date | string;
  } | null;
  unreadCount: number;
  messageCount: number;
};

function formatPreviewTime(date: Date | string | null | undefined) {
  if (!date) return "";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) {
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) {
    return d.toLocaleDateString("en-US", { weekday: "short" });
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function MessagesInbox({
  threads,
  currentRole,
  currentName,
  currentId,
  emptyActionLabel,
  emptyActionHref,
  onEmptyAction,
  initialApplicationId,
  onThreadOpened,
}: {
  threads: InboxThread[];
  currentRole: "worker" | "clinic";
  currentName: string;
  currentId: string;
  emptyActionLabel?: string;
  emptyActionHref?: string;
  onEmptyAction?: () => void;
  initialApplicationId?: string | null;
  onThreadOpened?: () => void;
}) {
  const [openId, setOpenId] = useState<string | null>(initialApplicationId ?? null);

  const active = useMemo(
    () => threads.find((t) => t.applicationId === openId) ?? null,
    [threads, openId],
  );

  if (threads.length === 0) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="No conversations yet"
        description={
          currentRole === "worker"
            ? "Apply to a position to message the clinic about shift details."
            : "When professionals apply, you can message them here."
        }
        actionLabel={emptyActionLabel}
        href={emptyActionHref}
        onAction={onEmptyAction}
        tip="Messages stay with each application so context is never lost."
      />
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="space-y-2 lg:col-span-2">
        {threads.map((thread) => {
          const selected = openId === thread.applicationId;
          return (
            <button
              key={thread.applicationId}
              type="button"
              onClick={() => {
                setOpenId(thread.applicationId);
                onThreadOpened?.();
              }}
              className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                selected
                  ? "border-primary/40 bg-primary/5"
                  : "hover:bg-muted/50"
              } ${thread.unreadCount > 0 ? "border-primary/20" : ""}`}
            >
              <Avatar className="h-10 w-10 shrink-0">
                <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                  {thread.otherInitials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className={`truncate text-sm ${thread.unreadCount > 0 ? "font-semibold" : "font-medium"}`}>
                    {thread.otherName}
                  </p>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {formatPreviewTime(thread.lastMessage?.createdAt)}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {thread.jobTitle} · {thread.jobDates}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <p className="truncate text-xs text-muted-foreground">
                    {thread.lastMessage
                      ? thread.lastMessage.content
                      : "No messages yet — say hello"}
                  </p>
                  {thread.unreadCount > 0 && (
                    <Badge variant="default" className="shrink-0 text-[10px] px-1.5 py-0 h-4 min-w-4 justify-center">
                      {thread.unreadCount}
                    </Badge>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="lg:col-span-3">
        {active ? (
          <Card>
            <CardContent className="p-4">
              <div className="mb-3">
                <h3 className="font-semibold">{active.otherName}</h3>
                <p className="text-xs text-muted-foreground">
                  {active.jobTitle} · {active.jobDates}
                </p>
              </div>
              <MessageThread
                applicationId={active.applicationId}
                currentRole={currentRole}
                currentName={currentName}
                currentId={currentId}
                otherName={active.otherName}
                unreadCount={active.unreadCount}
                defaultOpen
              />
            </CardContent>
          </Card>
        ) : (
          <Card className="border-dashed">
            <CardContent className="flex min-h-48 flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="mb-2 h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                Select a conversation to read and reply.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
