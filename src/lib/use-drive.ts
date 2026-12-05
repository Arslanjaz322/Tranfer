import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { disconnectDrive, DriveAuthError, hasDriveToken, wasConnectedBefore } from "@/lib/drive";
import { firebaseConfigured } from "@/integrations/firebase/client";
import { connectDrive } from "@/lib/google-signin";
import { forgetDriveRegistration, registerDrive } from "@/lib/drive-setup";

/** Tracks whether this browser currently holds a valid Google Drive token. */
export function useDrive(loginHint?: string | undefined) {
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const has = hasDriveToken();
    setConnected(has);
    setReady(true);
    // A token that arrived with Google sign-in: make sure the folder exists and the account is marked as set up.
    if (has) void registerDrive();
  }, []);

  const connect = useCallback(async () => {
    setBusy(true);
    try {
      await connectDrive({ loginHint });
      setConnected(true);
      void registerDrive(true);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't connect to Google Drive.");
      return false;
    } finally {
      setBusy(false);
    }
  }, [loginHint]);

  const disconnect = useCallback(() => {
    disconnectDrive();
    forgetDriveRegistration();
    setConnected(false);
  }, []);

  /** Call from catch blocks: flips back to "disconnected" when Google says the token ended. */
  const handleError = useCallback((e: unknown, fallback: string) => {
    if (e instanceof DriveAuthError) setConnected(false);
    toast.error(e instanceof Error ? e.message : fallback);
  }, []);

  return { connected, busy, ready, connect, disconnect, handleError, configured: firebaseConfigured(), returning: wasConnectedBefore() };
}
