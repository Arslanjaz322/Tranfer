/**
 * Trusted server-side data layer (Cloudflare D1). It enforces, on the backend where the browser cannot fake it:
 *  - the per-account file limit, name trimming, size limit and `filled_count` for saved files
 *  - the activity history (only this module writes it)
 *  - profile creation on first sign-in
 *
 * Tables (see migrations/0001_init.sql): users, documents, activity.
 * Every function takes the Firebase user id (`uid`) that requireFirebaseAuth verified, and only ever
 * touches rows of that user.
 */
import { db, type D1PreparedStatement } from "./db/d1.server";
import type { IdTokenClaims } from "./firebase/verify.server";
import { countFilled, LIMIT_MESSAGE, MAX_DATA_BYTES, MAX_FILES, MAX_NAME_LENGTH, stripGenerated } from "./file-rules";

export type Action = "created" | "saved" | "renamed" | "deleted";
export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

const nowIso = () => new Date().toISOString();
const fail = (error: string) => ({ ok: false as const, error });

function prepareName(raw: string): { name: string } | { error: string } {
  const name = raw.trim();
  if (!name) return { error: "Please enter a file name." };
  if (name.length > MAX_NAME_LENGTH) return { error: `File names can be at most ${MAX_NAME_LENGTH} characters.` };
  return { name };
}

function prepareData(raw: unknown): { json: string; filled: number } | { error: string } {
  const data = stripGenerated(raw);
  const json = JSON.stringify(data);
  if (new TextEncoder().encode(json).length > MAX_DATA_BYTES) return { error: "File is too large to save (over 900 KB)." };
  return { json, filled: countFilled(data) };
}

/**
 * Statements that record one history entry and touch the user's `last_activity_at`.
 * With `onlyIfDocument`, the entry is written only when that saved file exists (used for "created",
 * so nothing is logged when the limit check refused the save).
 */
function activityStatements(
  d: Awaited<ReturnType<typeof db>>,
  uid: string,
  docId: string,
  docName: string,
  action: Action,
  details: string | null,
  at: string,
  onlyIfDocument = false,
): D1PreparedStatement[] {
  const id = crypto.randomUUID();
  const insert = onlyIfDocument
    ? d
        .prepare(
          `INSERT INTO activity (id, user_id, document_id, document_name, action, details, created_at)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE EXISTS (SELECT 1 FROM documents WHERE id = ?3 AND user_id = ?2)`,
        )
        .bind(id, uid, docId, docName, action, details, at)
    : d
        .prepare(`INSERT INTO activity (id, user_id, document_id, document_name, action, details, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`)
        .bind(id, uid, docId, docName, action, details, at);
  const touch = d
    .prepare(
      `INSERT INTO users (id, created_at, last_activity_at) VALUES (?1, ?2, ?2)
       ON CONFLICT (id) DO UPDATE SET last_activity_at = excluded.last_activity_at`,
    )
    .bind(uid, at);
  return [insert, touch];
}

/* ---------------------------------------------------------------- profile */

export type ProfileRow = { id: string; email: string | null; full_name: string | null; avatar_url: string | null; created_at: string | null };

export async function ensureUserProfile(uid: string, claims: IdTokenClaims): Promise<{ ok: true }> {
  const d = await db();
  const at = nowIso();
  const email = typeof claims.email === "string" ? claims.email : null;
  const picture = typeof claims.picture === "string" ? claims.picture : null;
  const name = typeof claims.name === "string" && claims.name.trim() ? claims.name.trim().slice(0, 80) : null;
  await d
    .prepare(
      `INSERT INTO users (id, email, full_name, avatar_url, created_at, last_sign_in_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
       ON CONFLICT (id) DO UPDATE SET
         email = excluded.email,
         last_sign_in_at = excluded.last_sign_in_at,
         avatar_url = COALESCE(excluded.avatar_url, users.avatar_url),
         -- a name the person chose themselves is never overwritten by the sign-in provider
         full_name = COALESCE(NULLIF(users.full_name, ''), excluded.full_name)`,
    )
    .bind(uid, email, name, picture, at)
    .run();
  return { ok: true };
}

export async function updateProfileName(uid: string, fullName: string): Promise<Result<object>> {
  const name = fullName.trim();
  if (name.length > 80) return fail("Display name can be at most 80 characters.");
  const d = await db();
  const at = nowIso();
  await d
    .prepare(`INSERT INTO users (id, full_name, created_at) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET full_name = excluded.full_name`)
    .bind(uid, name || null, at)
    .run();
  return { ok: true };
}

export async function setDriveStatus(uid: string, connected: boolean, email: string | null): Promise<Result<object>> {
  const d = await db();
  const at = nowIso();
  await d
    .prepare(
      `INSERT INTO users (id, created_at, drive_connected, drive_email, drive_checked_at) VALUES (?1, ?2, ?3, ?4, ?2)
       ON CONFLICT (id) DO UPDATE SET drive_connected = excluded.drive_connected, drive_email = excluded.drive_email, drive_checked_at = excluded.drive_checked_at`,
    )
    .bind(uid, at, connected ? 1 : 0, connected ? email : null)
    .run();
  return { ok: true };
}

export async function readProfile(uid: string): Promise<ProfileRow | null> {
  const d = await db();
  const row = await d.prepare(`SELECT id, email, full_name, avatar_url, created_at FROM users WHERE id = ?1`).bind(uid).first<ProfileRow>();
  if (!row) return null;
  return { ...row, full_name: row.full_name || null };
}

/* ---------------------------------------------------------------- reading saved files and history */

export type FileSummaryRow = { id: string; name: string; filled_count: number; created_at: string; updated_at: string };
export type ActivityRow = { id: string; document_id: string | null; document_name: string; action: Action; details: string | null; created_at: string };

export async function listDocuments(uid: string): Promise<FileSummaryRow[]> {
  const d = await db();
  const res = await d
    .prepare(`SELECT id, name, filled_count, created_at, updated_at FROM documents WHERE user_id = ?1 ORDER BY updated_at DESC`)
    .bind(uid)
    .all<FileSummaryRow>();
  return res.results;
}

export async function listActivity(uid: string, max: number): Promise<ActivityRow[]> {
  const d = await db();
  const limit = Math.min(Math.max(Math.trunc(max) || 1, 1), 200);
  const res = await d
    .prepare(`SELECT id, document_id, document_name, action, details, created_at FROM activity WHERE user_id = ?1 ORDER BY created_at DESC LIMIT ?2`)
    .bind(uid, limit)
    .all<ActivityRow>();
  return res.results;
}

export async function readDocument(uid: string, id: string) {
  const d = await db();
  return d
    .prepare(`SELECT id, name, data_json, filled_count, updated_at FROM documents WHERE id = ?1 AND user_id = ?2`)
    .bind(id, uid)
    .first<{ id: string; name: string; data_json: string; filled_count: number; updated_at: string }>();
}

/* ---------------------------------------------------------------- saved files (writes) */

export async function createDocument(uid: string, rawName: string, rawData: unknown): Promise<Result<{ id: string; name: string }>> {
  const n = prepareName(rawName);
  if ("error" in n) return fail(n.error);
  const data = prepareData(rawData);
  if ("error" in data) return fail(data.error);

  const d = await db();
  const id = crypto.randomUUID();
  const at = nowIso();
  // One statement checks the limit and inserts, so two saves at the same instant cannot exceed it.
  const insert = d
    .prepare(
      `INSERT INTO documents (id, user_id, name, data_json, filled_count, created_at, updated_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?6 WHERE (SELECT COUNT(*) FROM documents WHERE user_id = ?2) < ?7`,
    )
    .bind(id, uid, n.name, data.json, data.filled, at, MAX_FILES);
  const results = await d.batch([insert, ...activityStatements(d, uid, id, n.name, "created", null, at, true)]);
  if (!results[0]?.meta.changes) return fail(LIMIT_MESSAGE);
  return { ok: true, id, name: n.name };
}

export async function saveDocumentContent(uid: string, id: string, rawData: unknown): Promise<Result<object>> {
  const data = prepareData(rawData);
  if ("error" in data) return fail(data.error);
  const d = await db();
  const cur = await d.prepare(`SELECT name, data_json FROM documents WHERE id = ?1 AND user_id = ?2`).bind(id, uid).first<{ name: string; data_json: string }>();
  if (!cur) return fail("That file could not be found in your account.");
  const at = nowIso();
  const unchanged = cur.data_json === data.json;
  await d.batch([
    d.prepare(`UPDATE documents SET data_json = ?1, filled_count = ?2, updated_at = ?3 WHERE id = ?4 AND user_id = ?5`).bind(data.json, data.filled, at, id, uid),
    ...(unchanged ? [] : activityStatements(d, uid, id, cur.name, "saved", null, at)),
  ]);
  return { ok: true };
}

export async function renameDocument(uid: string, id: string, rawName: string): Promise<Result<{ name: string }>> {
  const n = prepareName(rawName);
  if ("error" in n) return fail(n.error);
  const d = await db();
  const cur = await d.prepare(`SELECT name FROM documents WHERE id = ?1 AND user_id = ?2`).bind(id, uid).first<{ name: string }>();
  if (!cur) return fail("That file could not be found in your account.");
  const at = nowIso();
  await d.batch([
    d.prepare(`UPDATE documents SET name = ?1, updated_at = ?2 WHERE id = ?3 AND user_id = ?4`).bind(n.name, at, id, uid),
    ...(cur.name === n.name ? [] : activityStatements(d, uid, id, n.name, "renamed", `Renamed from "${cur.name}"`, at)),
  ]);
  return { ok: true, name: n.name };
}

export async function removeDocument(uid: string, id: string): Promise<Result<object>> {
  const d = await db();
  const cur = await d.prepare(`SELECT name FROM documents WHERE id = ?1 AND user_id = ?2`).bind(id, uid).first<{ name: string }>();
  if (!cur) return { ok: true }; // already gone
  const at = nowIso();
  await d.batch([
    d.prepare(`DELETE FROM documents WHERE id = ?1 AND user_id = ?2`).bind(id, uid),
    ...activityStatements(d, uid, id, cur.name, "deleted", null, at),
  ]);
  return { ok: true };
}
