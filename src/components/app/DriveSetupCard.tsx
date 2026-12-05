import { Cloud, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useDrive } from "@/lib/use-drive";

/**
 * Shown on the dashboard until the person's own Google Drive is connected. People who signed in with
 * Google are set up automatically; people who signed up with email connect a Google account here.
 */
export function DriveSetupCard() {
  const { user } = useAuth();
  const drive = useDrive(user?.provider === "google" ? (user.email ?? undefined) : undefined);
  if (!drive.ready || !drive.configured || drive.connected) return null;

  return (
    <section className="mt-6 flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-accent-foreground">
        <Cloud className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-semibold">Finish setup: connect Google Drive</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Records, images and PDFs are saved in your own Drive, in a folder called “Transfer Set Records”. We can only see files this app creates.
        </p>
      </div>
      <Button
        variant="ink"
        className="h-11 px-5"
        disabled={drive.busy}
        onClick={async () => {
          if (await drive.connect()) toast.success("Google Drive is ready");
        }}
      >
        {drive.busy && <Loader2 className="animate-spin" />} {drive.returning ? "Reconnect Google Drive" : "Connect Google Drive"}
      </Button>
    </section>
  );
}
