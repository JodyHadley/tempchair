import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = createMetadata({
  title: "Dashboard",
  description: "Manage your TempChair profile, positions, and applications.",
  path: "/dashboard",
  noIndex: true,
});

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionUser();
  if (!session) {
    redirect("/sign-in");
  }
  if (session.isAdmin) {
    redirect("/admin");
  }
  // Signed in but profile not finished (e.g. Google OAuth) — allow client setup UI
  if (!session.role || !session.profileId) {
    return children;
  }
  if (session.role !== "worker" && session.role !== "clinic") {
    redirect("/sign-in");
  }

  return children;
}
