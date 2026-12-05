-- Transfer Set: Cloudflare D1 schema (SQLite).
-- Safe to run more than once (IF NOT EXISTS). Apply with:
--   npx wrangler d1 migrations apply DB --remote
-- or paste this whole file into: Cloudflare dashboard -> D1 -> your database -> Console.

-- One row per signed-in person. `id` is the Firebase user id (uid).
CREATE TABLE IF NOT EXISTS users (
  id               TEXT PRIMARY KEY,
  email            TEXT,
  full_name        TEXT,
  avatar_url       TEXT,
  created_at       TEXT NOT NULL,
  last_sign_in_at  TEXT,
  last_activity_at TEXT,
  drive_connected  INTEGER NOT NULL DEFAULT 0,
  drive_email      TEXT,
  drive_checked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_users_created ON users (created_at DESC);

-- Saved files (only the filled-in details, see src/lib/file-rules.ts).
CREATE TABLE IF NOT EXISTS documents (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  name         TEXT NOT NULL,
  data_json    TEXT NOT NULL,
  filled_count INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_user ON documents (user_id, updated_at DESC);

-- History. One table feeds both "My activity" (filtered by user_id) and the owner panel (all rows).
CREATE TABLE IF NOT EXISTS activity (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL,
  document_id   TEXT,
  document_name TEXT NOT NULL,
  action        TEXT NOT NULL CHECK (action IN ('created', 'saved', 'renamed', 'deleted')),
  details       TEXT,
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity (created_at DESC);

-- Owner-managed site data: key 'home' = home page text (JSON), key 'branding' = logo (data URL).
CREATE TABLE IF NOT EXISTS site_kv (
  key        TEXT PRIMARY KEY,
  value      TEXT,
  updated_at TEXT NOT NULL
);

-- Shared templates: one config row + large JSON texts split into pieces.
CREATE TABLE IF NOT EXISTS site_config (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  rev          INTEGER NOT NULL,
  pages_chunks INTEGER NOT NULL,
  cats_chunks  INTEGER NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS site_chunks (
  kind TEXT    NOT NULL CHECK (kind IN ('pages', 'cats')),
  rev  INTEGER NOT NULL,
  idx  INTEGER NOT NULL,
  text TEXT    NOT NULL,
  PRIMARY KEY (kind, rev, idx)
);

-- Failed owner-panel sign-ins per address (lock-out after too many).
CREATE TABLE IF NOT EXISTS admin_lockouts (
  ip         TEXT PRIMARY KEY,
  failures   TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
