"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import { signInWithPassword as serverSignIn } from "@/lib/auth/sign-in-action";
import { signInErrorMessage } from "@/lib/auth/error-messages";
import type { AuthErrorCode } from "@/lib/auth/contract";
import { getClientSession } from "@/lib/auth/client-session-actions";
import { authUserFromSession, type AuthUser } from "@/lib/auth/auth-user";

export type { AuthUser };

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  needsProfile: boolean;
  pendingAuthUser: User | null;
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string; code?: AuthErrorCode }>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => void;
  setProfileComplete: (authUser: AuthUser) => void;
  refreshSession: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [pendingAuthUser, setPendingAuthUser] = useState<User | null>(null);
  const router = useRouter();
  const supabase = createClient();

  const applySupabaseUser = useCallback(async (supaUser: User | null) => {
    if (!supaUser) {
      setUser(null);
      setNeedsProfile(false);
      setPendingAuthUser(null);
      return null;
    }

    const authUser = authUserFromSession(supaUser, await getClientSession());
    if (authUser) {
      setUser(authUser);
      setNeedsProfile(false);
      setPendingAuthUser(null);
      return authUser;
    }

    // Signed in but no profile (e.g., new Google user)
    setUser(null);
    setPendingAuthUser(supaUser);
    setNeedsProfile(true);
    return null;
  }, []);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data } = await supabase.auth.getUser();
      return await applySupabaseUser(data.user);
    } catch {
      setUser(null);
      setNeedsProfile(false);
      setPendingAuthUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [applySupabaseUser, supabase]);

  useEffect(() => {
    let cancelled = false;

    void supabase.auth.getUser().then(async ({ data }) => {
      try {
        if (!cancelled) await applySupabaseUser(data.user ?? null);
      } catch {
        if (!cancelled) {
          setUser(null);
          setNeedsProfile(false);
          setPendingAuthUser(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        // INITIAL_SESSION can briefly report null before cookies are readable.
        // Keep the in-flight getUser() result instead of flashing a signed-out header.
        if (event === "INITIAL_SESSION" && !session?.user) return;

        try {
          await applySupabaseUser(session?.user ?? null);
        } catch {
          setUser(null);
          setNeedsProfile(false);
          setPendingAuthUser(null);
        }
      },
    );

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [applySupabaseUser, supabase]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      // Sign in on the server so per-IP / per-email rate limits apply and
      // unconfirmed emails get a distinct error code.
      const result = await serverSignIn({ email, password });
      if (!result.ok) {
        return { success: false, code: result.code, error: signInErrorMessage(result.code, result.retryAfter) };
      }
      await refreshSession();
      return { success: true };
    },
    [refreshSession],
  );

  const signInWithGoogle = useCallback(async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });
  }, [supabase]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setNeedsProfile(false);
    setPendingAuthUser(null);
    router.push("/");
  }, [supabase, router]);

  const setProfileComplete = useCallback((authUser: AuthUser) => {
    setUser(authUser);
    setNeedsProfile(false);
    setPendingAuthUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, needsProfile, pendingAuthUser, signIn, signInWithGoogle, signOut, setProfileComplete, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
