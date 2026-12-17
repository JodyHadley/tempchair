import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";

export const metadata: Metadata = createMetadata({
  title: "Check Your Email",
  description: "Confirm your TempChair account from the link we sent you.",
  path: "/sign-up/check-email",
  noIndex: true,
});

export default function CheckEmailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
