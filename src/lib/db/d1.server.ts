/**
 * Cloudflare D1 access (the database). Server-only.
 *
 * The D1 database is attached to the Worker as a binding called `DB` (see wrangler.jsonc).
 * The binding is found, in this order:
 *   1. the env object that Cloudflare hands to the Worker for the current request (set in src/server.ts),
 *   2. the `cloudflare:workers` module (available inside the Workers runtime).
 */

/* Minimal D1 types (so the project needs no extra type package). */
export interface D1Meta {
  changes?: number;
  last_row_id?: number;
  rows_read?: number;
  rows_written?: number;
}
export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  /** Runs all statements in one transaction: if one fails, none of them are applied. */
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

export const BINDING_NAME = "DB";

type EnvLike = Record<string, unknown> | null | undefined;
let runtimeEnv: EnvLike = null;

/** Called once per request from src/server.ts with the Worker's env (bindings). */
export function setRuntimeEnv(env: unknown): void {
  if (env && typeof env === "object") runtimeEnv = env as Record<string, unknown>;
}

function isD1(v: unknown): v is D1Database {
  return !!v && typeof (v as D1Database).prepare === "function" && typeof (v as D1Database).batch === "function";
}

export class DatabaseNotConnectedError extends Error {
  constructor() {
    super(`The database is not connected: add a D1 binding named "${BINDING_NAME}" (see SETUP-GUIDE.md, step 3).`);
    this.name = "DatabaseNotConnectedError";
  }
}

export async function db(): Promise<D1Database> {
  const fromEnv = runtimeEnv?.[BINDING_NAME];
  if (isD1(fromEnv)) return fromEnv;
  try {
    // Written with a variable so build tools leave it alone; it only exists inside Cloudflare Workers.
    const specifier = "cloudflare:workers";
    const mod = (await import(/* @vite-ignore */ specifier)) as { env?: Record<string, unknown> };
    const bound = mod.env?.[BINDING_NAME];
    if (isD1(bound)) {
      runtimeEnv = mod.env ?? null;
      return bound;
    }
  } catch {
    /* not running inside Workers (for example plain `vite dev`) */
  }
  throw new DatabaseNotConnectedError();
}

/** True when a D1 binding is reachable (used by the health check). */
export async function databaseConnected(): Promise<boolean> {
  try {
    await db();
    return true;
  } catch {
    return false;
  }
}
