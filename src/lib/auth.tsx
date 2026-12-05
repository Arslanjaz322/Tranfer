import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from "firebase/auth";
import type { QueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { firebaseConfigured, getFirebaseAuth, isUsableUser } from "@/integrations/firebase/client";
import { ensureProfile } from "@/lib/data.functions";
import { clearDriveToken, hasDriveToken } from "@/lib/drive";
import { forgetDriveRegistration, registerDrive } from "@/lib/drive-setup";
import { finishRedirectSignIn } from "@/lib/google-signin";

export { safeRedirect } from "@/lib/redirect";

export type AppUser = {
  id: string;
  email: string | null;
  name: string;
  avatar_url: string;
  created_at: string;
  last_sign_in_at: string | null;
  provider: "google" | "password";
};

type AuthState = { user: AppUser | null; loading: boolean };

const AuthContext = createContext<AuthState>({ user: null, loading: true });

const isoOrNull = (v: string | undefined) => {
  const t = v ? new Date(v).getTime() : NaN;
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};

function toAppUser(u: User): AppUser {
  const google = u.providerData.find((p) => p.providerId === "google.com");
  return {
    id: u.uid,
    email: u.email,
    name: u.displayName ?? google?.displayName ?? "",
    avatar_url: u.photoURL ?? google?.photoURL ?? "",
    created_at: isoOrNull(u.metadata.creationTime) ?? new Date().toISOString(),
    last_sign_in_at: isoOrNull(u.metadata.lastSignInTime),
    provider: google ? "google" : "password",
  };
}

/** Single app-wide session listener. Firebase remembers the session and refreshes tokens automatically. */
export function AuthProvider({ children, queryClient }: { children: ReactNode; queryClient: QueryClient }) {
  const router = useRouter();
  const [state, setState] = useState<AuthState>({ user: null, loading: true });
  const lastId = useRef<string | null>(null);

  useEffect(() => {
    if (!firebaseConfigured()) {
      setState({ user: null, loading: false });
      return;
    }
    void finishRedirectSignIn();
    const off = onAuthStateChanged(getFirebaseAuth(), (fb) => {
      // A password account that has not confirmed its email yet counts as signed out.
      const usable = isUsableUser(fb) ? fb : null;
      const next = usable ? toAppUser(usable) : null;
      setState({ user: next, loading: false });

      const id = next?.id ?? null;
      if (id === lastId.current) return;
      lastId.current = id;
      router.invalidate();
      if (next) {
        queryClient.invalidateQueries();
        // First sign-in creates the profile; Google sign-in also hands over a Drive token, so set Drive up now.
        void ensureProfile().catch(() => undefined);
        if (hasDriveToken()) void registerDrive();
      }
    });
    return off;
  }, [router, queryClient]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function displayName(user: AppUser | null | undefined, profileName?: string | null) {
  if (profileName) return profileName;
  return user?.name || user?.email?.split("@")[0] || "there";
}

export function avatarUrl(user: AppUser | null | undefined) {
  return user?.avatar_url ?? "";
}

export async function signOut(queryClient: QueryClient) {
  await queryClient.cancelQueries();
  queryClient.clear();
  try {
    // The tool keeps an unsaved working copy in this browser; drop it so the next person starts clean.
    localStorage.removeItem("pdt_doc");
  } catch {
    /* storage unavailable */
  }
  // A Drive token belongs to the person who just left this browser.
  clearDriveToken();
  forgetDriveRegistration();
  await firebaseSignOut(getFirebaseAuth());
}
