"use client";

import { AuthProvider } from "@/lib/auth-context";
import { HelpProvider } from "@/lib/help-context";
import { Toaster } from "@/components/ui/sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <HelpProvider>
        {children}
        <Toaster />
      </HelpProvider>
    </AuthProvider>
  );
}
