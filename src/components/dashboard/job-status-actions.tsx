"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { updateJobStatus } from "@/lib/db/actions";
import { toast } from "sonner";
import { CheckCircle2, CircleDot, XCircle } from "lucide-react";

type JobStatus = "open" | "filled" | "completed" | "cancelled";

export function JobStatusActions({
  jobId,
  clinicId,
  status,
  pendingCount,
  onDone,
}: {
  jobId: string;
  clinicId: string;
  status: string;
  pendingCount: number;
  onDone?: () => void;
}) {
  const [confirm, setConfirm] = useState<"filled" | "completed" | "cancelled" | null>(null);
  const [rejectRemaining, setRejectRemaining] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run(statusTarget: JobStatus, rejectPending?: boolean) {
    setLoading(true);
    setError("");
    try {
      const result = await updateJobStatus({
        jobId,
        clinicId,
        status: statusTarget,
        rejectRemainingPending: rejectPending,
      });
      if (!result.success) {
        const msg = result.error || "Something went wrong.";
        setError(msg);
        toast.error(msg);
        setLoading(false);
        return;
      }
      setConfirm(null);
      if (statusTarget === "filled") {
        toast.success("Position marked filled", {
          description:
            result.rejectedCount && result.rejectedCount > 0
              ? `${result.rejectedCount} pending applicant${result.rejectedCount !== 1 ? "s" : ""} declined.`
              : "Accepted professionals stay booked.",
        });
      } else if (statusTarget === "completed") {
        toast.success("Position marked completed", {
          description: "You can leave reviews for professionals.",
        });
      } else if (statusTarget === "cancelled") {
        toast.success("Position cancelled");
      }
      onDone?.();
    } catch {
      setError("Failed to update position. Please try again.");
      toast.error("Failed to update position. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (status === "cancelled") return null;

  return (
    <>
      <div className="flex flex-wrap gap-1.5 justify-end">
        {status === "open" && (
          <Button size="sm" variant="default" onClick={() => setConfirm("filled")}>
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Mark filled
          </Button>
        )}
        {(status === "open" || status === "filled") && (
          <Button size="sm" variant="outline" onClick={() => setConfirm("completed")}>
            <CircleDot className="h-3 w-3 mr-1" />
            Mark completed
          </Button>
        )}
        {status !== "completed" && (
          <Button size="sm" variant="ghost" onClick={() => setConfirm("cancelled")}>
            <XCircle className="h-3 w-3 mr-1" />
            Cancel
          </Button>
        )}
      </div>

      <Dialog open={!!confirm} onOpenChange={(open) => !open && !loading && setConfirm(null)}>
        <DialogContent className="sm:max-w-md" showCloseButton={!loading}>
          <DialogHeader>
            <DialogTitle>
              {confirm === "filled" && "Mark position filled?"}
              {confirm === "completed" && "Mark position completed?"}
              {confirm === "cancelled" && "Cancel this position?"}
            </DialogTitle>
            <DialogDescription>
              {confirm === "filled" &&
                "The position will no longer appear as open. Accepted professionals stay booked."}
              {confirm === "completed" &&
                "Use this after the shift is done so both sides can leave reviews."}
              {confirm === "cancelled" &&
                "This removes the posting from open listings. You can still see it in your history."}
            </DialogDescription>
          </DialogHeader>

          {confirm === "filled" && pendingCount > 0 && (
            <label className="flex items-start gap-2 rounded-lg border p-3 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={rejectRemaining}
                onChange={(e) => setRejectRemaining(e.target.checked)}
                disabled={loading}
              />
              <span>
                Decline {pendingCount} remaining pending applicant
                {pendingCount !== 1 ? "s" : ""} and email them
              </span>
            </label>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" disabled={loading} onClick={() => setConfirm(null)}>
              Back
            </Button>
            <Button
              variant={confirm === "cancelled" ? "destructive" : "default"}
              disabled={loading}
              onClick={() => {
                if (!confirm) return;
                void run(confirm, confirm === "filled" ? rejectRemaining : false);
              }}
            >
              {loading
                ? "Saving…"
                : confirm === "filled"
                  ? "Mark filled"
                  : confirm === "completed"
                    ? "Mark completed"
                    : "Cancel position"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
