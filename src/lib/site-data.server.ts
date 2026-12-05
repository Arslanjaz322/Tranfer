/**
 * Owner-managed site data (home page text, logo, shared templates), stored in Cloudflare D1 and
 * read/written only by trusted server code. The browser never talks to the database directly.
 *
 *   site_kv      key 'home'     -> value = home page text (JSON)
 *                key 'branding' -> value = logo (data URL)
 *   site_config  one row: current revision + how many pieces each template text has
 *   site_chunks  large JSON texts split into pieces (keeps every row far below D1's 2 MB row limit)
 */
import { db } from "./db/d1.server";

const nowIso = () => new Date().toISOString();

/* ---------------------------------------------------------------- key/value helpers */

async function readKv(key: string): Promise<{ value: string | null; updatedAt: string } | null> {
  const d = await db();
  const row = await d.prepare(`SELECT value, updated_at FROM site_kv WHERE key = ?1`).bind(key).first<{ value: string | null; updated_at: string }>();
  return row ? { value: row.value, updatedAt: row.updated_at } : null;
}

async function writeKv(key: string, value: string | null, at: string) {
  const d = await db();
  await d
    .prepare(`INSERT INTO site_kv (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .bind(key, value, at)
    .run();
}

/* ---------------------------------------------------------------- home page text */

export async function readHomeJson(): Promise<unknown | null> {
  const row = await readKv("home");
  if (!row || typeof row.value !== "string") return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

export async function writeHomeJson(content: unknown) {
  await writeKv("home", JSON.stringify(content), nowIso());
}

/* ---------------------------------------------------------------- logo */

export async function readBranding(): Promise<{ logo: string | null; updatedAt: string | null }> {
  const row = await readKv("branding");
  return { logo: row?.value ? row.value : null, updatedAt: row?.updatedAt ?? null };
}

export async function writeBranding(logo: string | null, at: string) {
  await writeKv("branding", logo, at);
}

/* ---------------------------------------------------------------- shared templates (chunked) */

/** Characters per stored piece: even at 3 bytes per character this stays well under D1's 2 MB row limit. */
export const CHUNK_CHARS = 300_000;
/** Pieces per database request (keeps each request modest in size). */
const PIECES_PER_REQUEST = 4;

/** Splits text into pieces without ever cutting a surrogate pair in half. */
export function splitText(text: string, size = CHUNK_CHARS): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    let end = Math.min(i + size, text.length);
    if (end < text.length) {
      const last = text.charCodeAt(end - 1);
      if (last >= 0xd800 && last <= 0xdbff) end -= 1;
    }
    out.push(text.slice(i, end));
    i = end;
  }
  return out.length ? out : [""];
}

export type TemplateConfig = { rev: number; pagesText: string; catsText: string };

async function readPieces(kind: "pages" | "cats", rev: number, count: number): Promise<string | null> {
  const d = await db();
  let out = "";
  for (let from = 0; from < count; from += PIECES_PER_REQUEST) {
    const to = Math.min(from + PIECES_PER_REQUEST, count) - 1;
    const res = await d
      .prepare(`SELECT idx, text FROM site_chunks WHERE kind = ?1 AND rev = ?2 AND idx BETWEEN ?3 AND ?4 ORDER BY idx`)
      .bind(kind, rev, from, to)
      .all<{ idx: number; text: string }>();
    if (res.results.length !== to - from + 1) return null; // a piece is missing (a save landed while reading)
    for (const r of res.results) out += r.text;
  }
  return out;
}

export async function readConfigMeta(): Promise<{ rev: number; pagesChunks: number; catsChunks: number } | null> {
  const d = await db();
  const row = await d.prepare(`SELECT rev, pages_chunks, cats_chunks FROM site_config WHERE id = 1`).first<{ rev: number; pages_chunks: number; cats_chunks: number }>();
  if (!row) return null;
  return { rev: Number(row.rev), pagesChunks: Number(row.pages_chunks), catsChunks: Number(row.cats_chunks) };
}

/** Returns null when nothing has been saved yet. Retries once if a save lands while reading. */
export async function readConfig(): Promise<TemplateConfig | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const meta = await readConfigMeta();
    if (!meta) return null;
    const pagesText = await readPieces("pages", meta.rev, meta.pagesChunks);
    const catsText = await readPieces("cats", meta.rev, meta.catsChunks);
    if (pagesText !== null && catsText !== null) return { rev: meta.rev, pagesText, catsText };
  }
  throw new Error("Templates changed while loading. Please try again.");
}

/**
 * Saves templates as revision `nextRev`: new pieces first (nobody reads them yet), then one atomic step
 * that points `site_config` at them and removes every piece of older revisions.
 * (`prev` is accepted for the caller's convenience; cleanup removes all other revisions anyway.)
 */
export async function writeConfig(_prev: { rev: number; pagesChunks: number; catsChunks: number } | null, nextRev: number, pagesText: string, catsText: string) {
  const d = await db();
  const pages = splitText(pagesText);
  const cats = splitText(catsText);
  const inserts = [
    ...pages.map((t, i) => d.prepare(`INSERT OR REPLACE INTO site_chunks (kind, rev, idx, text) VALUES ('pages', ?1, ?2, ?3)`).bind(nextRev, i, t)),
    ...cats.map((t, i) => d.prepare(`INSERT OR REPLACE INTO site_chunks (kind, rev, idx, text) VALUES ('cats', ?1, ?2, ?3)`).bind(nextRev, i, t)),
  ];
  for (let i = 0; i < inserts.length; i += PIECES_PER_REQUEST) await d.batch(inserts.slice(i, i + PIECES_PER_REQUEST));

  await d.batch([
    d
      .prepare(
        `INSERT INTO site_config (id, rev, pages_chunks, cats_chunks, updated_at) VALUES (1, ?1, ?2, ?3, ?4)
         ON CONFLICT (id) DO UPDATE SET rev = excluded.rev, pages_chunks = excluded.pages_chunks, cats_chunks = excluded.cats_chunks, updated_at = excluded.updated_at`,
      )
      .bind(nextRev, pages.length, cats.length, nowIso()),
    d.prepare(`DELETE FROM site_chunks WHERE rev <> ?1`).bind(nextRev),
  ]);
}
