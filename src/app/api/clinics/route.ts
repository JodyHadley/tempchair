import { NextResponse } from "next/server";
import { getDirectoryViewer } from "@/lib/access/directory-viewer";
import { loadDirectoryClinics } from "@/lib/access/directory-queries";
import { canViewFullClinicDetails } from "@/lib/access/directory-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getDirectoryViewer();
  const clinics = await loadDirectoryClinics(viewer);
  const full = canViewFullClinicDetails(viewer);
  return NextResponse.json({
    access: full ? "full" : "names",
    prompt: full ? null : "sign-in",
    clinics,
  });
}
