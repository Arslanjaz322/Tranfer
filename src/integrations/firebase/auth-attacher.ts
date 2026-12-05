import { createMiddleware } from "@tanstack/react-start";

import { firebaseConfigured, getFirebaseAuth, isUsableUser } from "./client";

// Registered as a global `functionMiddleware` in `src/start.ts`: the browser attaches the signed-in
// user's Firebase ID token to every server-function call so the server can tell who is calling.
export const attachFirebaseAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  let token: string | undefined;
  if (firebaseConfigured()) {
    try {
      const auth = getFirebaseAuth();
      await auth.authStateReady();
      if (isUsableUser(auth.currentUser)) token = await auth.currentUser.getIdToken();
    } catch {
      /* no token: the server answers "Unauthorized" for protected calls */
    }
  }
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});
