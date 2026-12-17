import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";

export const metadata: Metadata = createMetadata({
  title: "Confirmation Link Didn't Work",
  description: "The TempChair email confirmation link could not be used.",
  path: "/auth/confirm/error",
  noIndex: true,
});

export default function ConfirmErrorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
