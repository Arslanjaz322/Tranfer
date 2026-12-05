/**
 * Server-side Firebase setting. Firebase is used for sign-in only, and the server only has to check
 * the ID token the browser sends, which needs nothing but the project id (a public value).
 * No service-account key is needed any more: the database is Cloudflare D1.
 */
function readEnv(name: string): string | undefined {
  const v = typeof process !== "undefined" ? process.env[name] : undefined;
  return v && v.trim() ? v.trim() : undefined;
}

export function projectId(): string {
  const id = readEnv("FIREBASE_PROJECT_ID") ?? (import.meta.env["VITE_FIREBASE_PROJECT_ID"] as string | undefined);
  if (!id) throw new Error("Missing VITE_FIREBASE_PROJECT_ID (or FIREBASE_PROJECT_ID).");
  return id;
}
