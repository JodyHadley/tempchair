import { NextResponse } from "next/server";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryWorkers } from "@/lib/access/directory-queries";
import { workerDirectoryPrompt } from "@/lib/access/directory-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getDirectoryViewer();
  const workers = await loadDirectoryWorkers(viewer);
  const access = workers.every((worker) => worker.access === "full")
    ? "full"
    : workers.some((worker) => worker.access === "full")
      ? "mixed"
      : "names";
  return NextResponse.json({
    access,
    prompt: workerDirectoryPrompt(viewer),
    workers,
  });
}
