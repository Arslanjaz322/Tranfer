import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { toast } from "sonner";

import { BrandMark } from "@/components/app/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { firebaseConfigured, getFirebaseAuth } from "@/integrations/firebase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — Transfer Set" },
      { name: "description", content: "Choose a new password for your Transfer Set account." },
      { property: "og:title", content: "Set a new password — Transfer Set" },
      { property: "og:description", content: "Choose a new password for your Transfer Set account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [account, setAccount] = useState("");
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">("checking");

  // Firebase can send people to this page (set it as the action URL under Authentication → Templates).
  // The link carries a one-time code that we check before showing the form.
  useEffect(() => {
    const oob = new URLSearchParams(window.location.search).get("oobCode");
    if (!oob || !firebaseConfigured()) {
      setStatus("invalid");
      return;
    }
    verifyPasswordResetCode(getFirebaseAuth(), oob)
      .then((email) => {
        setCode(oob);
        setAccount(email);
        setStatus("ready");
      })
      .catch(() => setStatus("invalid"));
  }, []);

  async function submit() {
    if (password.length < 8) {
      toast.error("Use at least 8 characters for your password.");
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset(getFirebaseAuth(), code, password);
      toast.success("Password updated. Please sign in.");
      navigate({ to: "/auth", replace: true });
    } catch (e) {
      const c = (e as { code?: string }).code ?? "";
      toast.error(c === "auth/weak-password" ? "Use at least 8 characters for your password." : "This link has expired or was already used.");
      if (c !== "auth/weak-password") setStatus("invalid");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-5">
      <div className="w-full max-w-[350px] animate-rise">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandMark compact />
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">Set a new password</h1>
          {status === "ready" && account && <p className="mt-2 text-sm text-muted-foreground">For {account}</p>}
        </div>
        {status === "ready" ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <Input className="h-12 rounded-full bg-card px-5" type="password" autoComplete="new-password" placeholder="New password (8+ characters)" aria-label="New password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" variant="ink" size="xl" className="w-full" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Save new password
            </Button>
          </form>
        ) : status === "checking" ? (
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Checking your link…</p>
        ) : (
          <div className="text-center text-sm text-muted-foreground">
            This link has expired or was already used. Request a new one from the sign-in page.
            <Button asChild variant="pill" className="mt-4 w-full"><Link to="/auth">Back to sign in</Link></Button>
          </div>
        )}
      </div>
    </div>
  );
}
