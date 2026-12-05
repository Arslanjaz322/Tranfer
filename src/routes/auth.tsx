import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Lock } from "lucide-react";
import { toast } from "sonner";

import { BrandMark } from "@/components/app/BrandMark";
import { EmailAuthForm } from "@/components/app/EmailAuthForm";
import { GoogleButton } from "@/components/app/GoogleButton";
import { Button } from "@/components/ui/button";
import { firebaseConfigured } from "@/integrations/firebase/client";
import { safeRedirect, useAuth } from "@/lib/auth";
import { signInWithGoogle } from "@/lib/google-signin";

const REDIRECT_KEY = "pdt_after_login";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const r = safeRedirect(search["redirect"]);
    return r ? { redirect: r } : {};
  },
  head: () => ({
    meta: [
      { title: "Sign in — Transfer Set" },
      { name: "description", content: "Sign in with Google or email to save and manage your property documents." },
      { property: "og:title", content: "Sign in — Transfer Set" },
      { property: "og:description", content: "Sign in with Google or email to save and manage your property documents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function googleError(code: string) {
  switch (code) {
    case "auth/unauthorized-domain":
      return "This website address isn't allowed for sign-in yet. Add it under Firebase → Authentication → Settings → Authorized domains.";
    case "auth/operation-not-allowed":
      return "Google sign-in isn't turned on in Firebase yet.";
    case "auth/network-request-failed":
      return "Network problem. Check your internet connection and try again.";
    case "auth/account-exists-with-different-credential":
      return "An account with this email already exists. Sign in with your email and password instead.";
    default:
      return "Google sign-in didn't complete. Please try again.";
  }
}

function AuthPage() {
  const { redirect } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  // Once a session exists (including after returning from Google), go to the intended page.
  useEffect(() => {
    if (loading || !user) return;
    let target = redirect;
    try {
      target = target ?? safeRedirect(sessionStorage.getItem(REDIRECT_KEY));
      sessionStorage.removeItem(REDIRECT_KEY);
    } catch {
      /* storage unavailable */
    }
    navigate({ to: target ?? "/tool", replace: true });
  }, [user, loading, redirect, navigate]);

  async function google() {
    if (!firebaseConfigured()) {
      toast.error("Sign-in isn't set up yet: the Firebase settings are missing (see FIREBASE-SETUP.md).");
      return;
    }
    setBusy(true);
    try {
      if (redirect) sessionStorage.setItem(REDIRECT_KEY, redirect);
    } catch {
      /* storage unavailable */
    }
    try {
      // Google sign-in also connects the person's own Google Drive in the same step.
      const result = await signInWithGoogle();
      if (result === "redirecting") return; // the page is leaving for Google; the effect above handles the return
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        toast.error(googleError(code));
      }
    }
    setBusy(false);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
        <Button asChild variant="ghost" size="sm" className="rounded-full">
          <Link to="/"><ArrowLeft /> Back</Link>
        </Button>
      </header>

      <main className="flex flex-1 items-start justify-center px-5 pt-6 pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-[350px] animate-rise">
          <div className="mb-8 flex flex-col items-center text-center">
            <BrandMark compact />
            <h1 className="mt-6 text-2xl font-semibold tracking-tight">Sign in to your account</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Save your documents and open them again on any device.
            </p>
          </div>

          <GoogleButton onClick={google} loading={busy} />

          <div className="my-5 flex items-center gap-3 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            <span className="h-px flex-1 bg-border" /> or use email <span className="h-px flex-1 bg-border" />
          </div>

          <EmailAuthForm />

          <Button asChild variant="pill" size="xl" className="mt-6 w-full">
            <Link to="/tool">Continue as guest</Link>
          </Button>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <Lock className="size-3.5" /> We use your name and email. Google Drive access is limited to files this app creates.
          </p>
          <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
            By signing in, you agree to our{" "}
            <Link to="/terms" className="font-medium text-foreground underline">Terms of Service</Link> and{" "}
            <Link to="/privacy" className="font-medium text-foreground underline">Privacy Policy</Link>.
          </p>
        </div>
      </main>
    </div>
  );
}
