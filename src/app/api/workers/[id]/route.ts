import { NextResponse } from "next/server";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryWorker } from "@/lib/access/directory-queries";
import { workerDirectoryPrompt } from "@/lib/access/directory-access";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await getDirectoryViewer();
  const { id } = await params;
  const worker = await loadDirectoryWorker(viewer, id);
  if (!worker) {
    return NextResponse.json({ error: "Dental professional not found.", code: "not_found" }, { status: 404 });
  }
  return NextResponse.json({
    access: worker.access,
    prompt: worker.access === "full" ? null : workerDirectoryPrompt(viewer),
    worker,
  });
}
