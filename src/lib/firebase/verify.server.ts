/**
 * Verifies a Firebase Auth ID token on Cloudflare Workers using only WebCrypto
 * (the Firebase Admin SDK does not run on Workers).
 * Checks signature (Google's public keys), issuer, audience, expiry and subject.
 */
import { projectId } from "./env.server";

const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const KEY_TTL_MS = 60 * 60 * 1000;
const dec = new TextDecoder();

export type IdTokenClaims = {
  sub: string;
  aud?: string;
  iss?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  auth_time?: number;
  iat: number;
  exp: number;
  firebase?: { sign_in_provider?: string };
  [k: string]: unknown;
};

type Jwk = JsonWebKey & { kid?: string };
let keyCache: { at: number; keys: Map<string, CryptoKey> } | null = null;

export function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function loadKeys(): Promise<Map<string, CryptoKey>> {
  const res = await fetch(JWKS_URL);
  if (!res.ok) throw new Error("Could not load Google's token keys.");
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of body.keys ?? []) {
    if (!jwk.kid) continue;
    keys.set(jwk.kid, await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
  }
  keyCache = { at: Date.now(), keys };
  return keys;
}

async function keyFor(kid: string): Promise<CryptoKey | undefined> {
  if (keyCache && Date.now() - keyCache.at < KEY_TTL_MS) {
    const hit = keyCache.keys.get(kid);
    if (hit) return hit;
  }
  // Unknown key id (Google rotated keys) or expired cache: fetch once more.
  return (await loadKeys()).get(kid);
}

/** Test hook: lets tests supply their own public key instead of fetching Google's. */
export function _setKeyCacheForTests(keys: Map<string, CryptoKey> | null) {
  keyCache = keys ? { at: Date.now(), keys } : null;
}

export async function verifyIdToken(token: string, nowMs = Date.now(), expectedProject?: string): Promise<IdTokenClaims | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [h, p, s] = parts as [string, string, string];
    const header = JSON.parse(dec.decode(b64urlToBytes(h))) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || !header.kid) return null;

    const key = await keyFor(header.kid);
    if (!key) return null;
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
    if (!ok) return null;

    const claims = JSON.parse(dec.decode(b64urlToBytes(p))) as IdTokenClaims;
    const project = expectedProject ?? projectId();
    const now = Math.floor(nowMs / 1000);
    if (claims.aud !== project) return null;
    if (claims.iss !== `https://securetoken.google.com/${project}`) return null;
    if (typeof claims.exp !== "number" || claims.exp <= now) return null;
    if (typeof claims.iat !== "number" || claims.iat > now + 300) return null;
    if (typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128) return null;
    return claims;
  } catch {
    return null;
  }
}
