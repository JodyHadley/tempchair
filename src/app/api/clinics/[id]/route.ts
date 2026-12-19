import { NextResponse } from "next/server";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryClinic } from "@/lib/access/directory-queries";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await getDirectoryViewer();
  const { id } = await params;
  const clinic = await loadDirectoryClinic(viewer, id);
  if (!clinic) {
    return NextResponse.json({ error: "Clinic not found.", code: "not_found" }, { status: 404 });
  }
  return NextResponse.json({
    access: clinic.access,
    prompt: clinic.access === "full" ? null : "sign-in",
    clinic,
  });
}
