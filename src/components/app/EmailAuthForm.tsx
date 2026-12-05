import { useState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from "firebase/auth";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { firebaseConfigured, getFirebaseAuth } from "@/integrations/firebase/client";

type Mode = "signin" | "signup" | "forgot";

const FIELD = "h-12 rounded-full bg-card px-5";

function friendly(e: unknown, fallback = "Something went wrong. Please try again.") {
  const code = (e as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-login-credentials":
      return "Email or password is incorrect.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Sign in instead, or use Continue with Google.";
    case "auth/weak-password":
      return "Use at least 8 characters for your password.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Network problem. Check your internet connection and try again.";
    case "auth/operation-not-allowed":
      return "Email sign-up isn't turned on in Firebase yet (Authentication → Sign-in method → Email/Password).";
    case "auth/unauthorized-continue-uri":
    case "auth/unauthorized-domain":
      return "This website address isn't allowed yet. Add it under Firebase → Authentication → Settings → Authorized domains.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    default:
      return e instanceof Error && !code ? e.message : fallback;
  }
}

/** Where the email links bring the person back to. */
function actionSettings() {
  return { url: `${window.location.origin}/auth` };
}

/**
 * Email + password sign-in, sign-up and password reset. New accounts must confirm their email before
 * they count as signed in (the app treats an unconfirmed account as signed out).
 */
export function EmailAuthForm() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | "confirm" | "reset">(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resending, setResending] = useState(false);

  /** Signs in just long enough to send a fresh confirmation email, then signs out again. */
  async function resendConfirmation() {
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail) || !password) {
      toast.error("Enter your email and password above, then tap resend.");
      return;
    }
    setResending(true);
    try {
      const auth = getFirebaseAuth();
      const { user } = await signInWithEmailAndPassword(auth, mail, password);
      if (user.emailVerified) {
        await firebaseSignOut(auth);
        toast.success("Your email is already confirmed. Tap Sign in.");
        setUnconfirmed(false);
        return;
      }
      await sendEmailVerification(user, actionSettings());
      await firebaseSignOut(auth);
      setSent("confirm");
    } catch (e) {
      toast.error(friendly(e, "Could not send the email. Please try again."));
    } finally {
      setResending(false);
    }
  }

  async function submit() {
    if (!firebaseConfigured()) {
      toast.error("Sign-in isn't set up yet: the Firebase settings are missing (see FIREBASE-SETUP.md).");
      return;
    }
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (mode !== "forgot" && !password) {
      toast.error("Please enter your password.");
      return;
    }
    if (mode === "signup" && password.length < 8) {
      toast.error("Use at least 8 characters for your password.");
      return;
    }
    setBusy(true);
    const auth = getFirebaseAuth();
    try {
      if (mode === "signin") {
        setUnconfirmed(false);
        const { user } = await signInWithEmailAndPassword(auth, mail, password);
        if (!user.emailVerified) {
          await firebaseSignOut(auth);
          setUnconfirmed(true);
          toast.error("Please confirm your email first — check your inbox for the link.");
        }
        // A confirmed account is picked up by the auth page, which redirects automatically.
      } else if (mode === "signup") {
        const { user } = await createUserWithEmailAndPassword(auth, mail, password);
        if (name.trim()) await updateProfile(user, { displayName: name.trim() });
        await sendEmailVerification(user, actionSettings());
        await firebaseSignOut(auth);
        setSent("confirm");
      } else {
        try {
          await sendPasswordResetEmail(auth, mail, actionSettings());
        } catch (e) {
          // Never reveal whether an address has an account.
          if ((e as { code?: string }).code !== "auth/user-not-found") throw e;
        }
        setSent("reset");
      }
    } catch (e) {
      toast.error(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-card">
        <MailCheck className="mx-auto size-7 text-brand" />
        <h2 className="mt-3 font-semibold">Check your email</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {sent === "confirm"
            ? <>We sent a confirmation link to <span className="font-medium text-foreground">{email.trim()}</span>. Open it, then come back here and sign in. Check your spam folder if you don't see it.</>
            : <>If an account exists for <span className="font-medium text-foreground">{email.trim()}</span>, we sent a link to set a new password.</>}
        </p>
        <Button type="button" variant="link" className="mt-1" onClick={() => { setSent(null); setUnconfirmed(false); setMode("signin"); }}>
          Back to sign in
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {mode === "signup" && (
        <Input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" aria-label="Your name" maxLength={80} />
      )}
      <Input className={FIELD} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" aria-label="Email address" />
      {mode !== "forgot" && (
        <Input
          className={FIELD}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === "signup" ? "Create a password (8+ characters)" : "Password"}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          aria-label="Password"
        />
      )}
      <Button type="submit" variant="ink" size="xl" className="w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />}
        {mode === "signin" ? "Sign in with email" : mode === "signup" ? "Create account" : "Send reset link"}
      </Button>
      {unconfirmed && (
        <button type="button" className="w-full px-2 text-center text-sm font-semibold hover:underline" disabled={resending} onClick={() => void resendConfirmation()}>
          {resending ? "Sending…" : "Resend confirmation email"}
        </button>
      )}
      <div className="flex items-center justify-between px-2 text-sm">
        {mode === "signin" ? (
          <>
            <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setMode("forgot")}>Forgot password?</button>
            <button type="button" className="font-semibold hover:underline" onClick={() => setMode("signup")}>Create account</button>
          </>
        ) : (
          <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setMode("signin")}>
            {mode === "signup" ? "Already have an account? " : ""}<span className="font-semibold text-foreground">Sign in</span>
          </button>
        )}
      </div>
    </form>
  );
}
