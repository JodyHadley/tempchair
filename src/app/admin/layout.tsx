import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSignOut } from "@/components/admin/admin-header";
import { AdminNav } from "@/components/admin/admin-nav";
import { createMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = createMetadata({
  title: "Admin",
  description: "TempChair administration.",
  path: "/admin",
  noIndex: true,
});

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionUser();

  if (!session || !session.isAdmin) {
    redirect("/sign-in");
  }

  return (
    <div className="min-h-[calc(100vh-8rem)]">
      <div className="border-b border-white/10 bg-navy text-white">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-gold">Admin Dashboard</span>
              <span className="text-xs text-white/60">— {session.email}</span>
            </div>
            <AdminSignOut />
          </div>
        </div>
      </div>
      <div className="border-b">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <AdminNav />
        </div>
      </div>
      {children}
    </div>
  );
}
