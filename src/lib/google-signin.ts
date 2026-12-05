import { GoogleAuthProvider, getRedirectResult, linkWithPopup, reauthenticateWithPopup, signInWithPopup, signInWithRedirect } from "firebase/auth";

import { getFirebaseAuth } from "@/integrations/firebase/client";
import { currentDriveToken, DRIVE_SCOPE, DriveAuthError, saveDriveToken } from "@/lib/drive";

function googleProvider() {
  const provider = new GoogleAuthProvider();
  // One consent screen covers both sign-in and the person's own Google Drive (only files this app creates).
  provider.addScope(DRIVE_SCOPE);
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

type PopupResult = Awaited<ReturnType<typeof signInWithPopup>>;

/** Keeps the Drive access token Google handed over together with the sign-in. */
export function rememberDriveToken(result: PopupResult | null) {
  if (!result) return;
  const cred = GoogleAuthProvider.credentialFromResult(result);
  if (cred?.accessToken) saveDriveToken(cred.accessToken, 3500);
}

/** Google sign-in. Falls back to a full-page redirect when the browser blocks the popup. */
export async function signInWithGoogle(): Promise<"signed-in" | "redirecting"> {
  const auth = getFirebaseAuth();
  try {
    rememberDriveToken(await signInWithPopup(auth, googleProvider()));
    return "signed-in";
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, googleProvider());
      return "redirecting";
    }
    throw e;
  }
}

/** Call once on page load: completes a redirect-based Google sign-in and keeps its Drive token. */
export async function finishRedirectSignIn() {
  try {
    rememberDriveToken((await getRedirectResult(getFirebaseAuth())) as PopupResult | null);
  } catch {
    /* no redirect in progress, or it failed: the sign-in page shows the usual state */
  }
}

/**
 * Gets a Google Drive token through Firebase Auth (no separate Google client ID needed).
 * Must be called from a click. Google users re-confirm; email users link a Google account once.
 */
export async function connectDrive(opts: { loginHint?: string | undefined } = {}): Promise<string> {
  const existing = currentDriveToken();
  if (existing) return existing;
  const auth = getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) throw new DriveAuthError("Please sign in first.");
  const provider = googleProvider();
  if (opts.loginHint) provider.setCustomParameters({ prompt: "select_account", login_hint: opts.loginHint });
  const hasGoogle = user.providerData.some((p) => p.providerId === "google.com");
  try {
    const result = hasGoogle ? await reauthenticateWithPopup(user, provider) : await linkWithPopup(user, provider);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    if (!cred?.accessToken) throw new DriveAuthError("Google Drive access was not granted.");
    saveDriveToken(cred.accessToken, 3500);
    return cred.accessToken;
  } catch (e) {
    if (e instanceof DriveAuthError) throw e;
    const code = (e as { code?: string }).code ?? "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      throw new DriveAuthError("The Google window was closed before finishing.");
    }
    if (code === "auth/popup-blocked") throw new DriveAuthError("Your browser blocked the Google window. Allow pop-ups for this site and try again.");
    if (code === "auth/credential-already-in-use" || code === "auth/email-already-in-use") {
      throw new DriveAuthError("That Google account is already used by another Transfer Set login. Pick a different Google account.");
    }
    if (code === "auth/unauthorized-domain") throw new DriveAuthError("This website address isn't allowed yet: add it under Firebase > Authentication > Settings > Authorized domains.");
    throw new DriveAuthError(e instanceof Error ? e.message : "Google Drive access failed.");
  }
}
