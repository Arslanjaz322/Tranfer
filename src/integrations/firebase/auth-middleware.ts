import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

/** Server functions that need a signed-in user: verifies the Firebase ID token sent by the browser. */
export const requireFirebaseAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const request = getRequest();
  const authHeader = request?.headers?.get("authorization");
  if (!authHeader) throw new Error("Unauthorized: No authorization header provided");
  if (!authHeader.startsWith("Bearer ")) throw new Error("Unauthorized: Only Bearer tokens are supported");
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) throw new Error("Unauthorized: No token provided");

  const { verifyIdToken } = await import("@/lib/firebase/verify.server");
  const claims = await verifyIdToken(token);
  if (!claims) throw new Error("Unauthorized: Invalid token");
  if (claims.email_verified !== true) throw new Error("Unauthorized: Please confirm your email first");

  return next({ context: { userId: claims.sub, claims } });
});
