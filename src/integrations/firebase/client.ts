/**
 * Browser-side Firebase (Authentication only; the database is Cloudflare D1, reached through server functions).
 * Everything is created lazily so that importing this
 * file during server-side rendering never touches browser-only APIs.
 */
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth, type User } from "firebase/auth";

function env(name: string): string {
  const v = (import.meta.env as Record<string, string | undefined>)[name];
  return v && v.trim() ? v.trim() : "";
}

export function firebaseConfigured(): boolean {
  return !!(env("VITE_FIREBASE_API_KEY") && env("VITE_FIREBASE_PROJECT_ID") && env("VITE_FIREBASE_APP_ID"));
}

export function getFirebaseApp(): FirebaseApp {
  if (!firebaseConfigured()) {
    throw new Error("Firebase isn't set up yet: add the VITE_FIREBASE_* variables (see FIREBASE-SETUP.md).");
  }
  if (getApps().length) return getApp();
  const projectId = env("VITE_FIREBASE_PROJECT_ID");
  return initializeApp({
    apiKey: env("VITE_FIREBASE_API_KEY"),
    authDomain: env("VITE_FIREBASE_AUTH_DOMAIN") || `${projectId}.firebaseapp.com`,
    projectId,
    appId: env("VITE_FIREBASE_APP_ID"),
  });
}

export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseApp());
}

/** Password accounts must confirm their email first; Google accounts arrive already verified. */
export function isUsableUser(user: User | null | undefined): user is User {
  if (!user) return false;
  const viaGoogle = user.providerData.some((p) => p.providerId === "google.com");
  return viaGoogle || user.emailVerified;
}

/** Waits until Firebase has restored the saved session, then returns the usable user (or null). */
export async function waitForAuthUser(): Promise<User | null> {
  if (typeof window === "undefined" || !firebaseConfigured()) return null;
  const auth = getFirebaseAuth();
  await auth.authStateReady();
  return isUsableUser(auth.currentUser) ? auth.currentUser : null;
}
