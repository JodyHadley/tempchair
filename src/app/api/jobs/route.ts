import { NextResponse } from "next/server";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryJobs } from "@/lib/access/directory-queries";
import { jobsListResponse } from "@/lib/access/directory-responses";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getDirectoryViewer();
  const jobs = await loadDirectoryJobs(viewer);
  const result = jobsListResponse(viewer, jobs ?? []);
  return NextResponse.json(result.body, { status: result.status });
}
