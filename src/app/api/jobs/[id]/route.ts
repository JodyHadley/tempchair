import { NextResponse } from "next/server";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryJob } from "@/lib/access/directory-queries";
import { jobDetailResponse } from "@/lib/access/directory-responses";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await getDirectoryViewer();
  const { id } = await params;
  const job = await loadDirectoryJob(viewer, id);
  if (job === "unauthenticated") {
    const result = jobDetailResponse(viewer, null);
    return NextResponse.json(result.body, { status: result.status });
  }
  const result = jobDetailResponse(viewer, job);
  return NextResponse.json(result.body, { status: result.status });
}
