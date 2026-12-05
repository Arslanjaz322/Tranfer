/** Owner-panel data (Cloudflare D1): sign-in lock-out records and the overview numbers. Server-only. */
import { db } from "./db/d1.server";

/** Safe record key for an address. */
export function lockoutKey(ip: string) {
  return `ip_${ip.replace(/[^A-Za-z0-9._:-]/g, "_").slice(0, 100)}`;
}

/** Failed sign-in times (ISO strings) of this address that are newer than `sinceIso`. */
export async function recentFailures(ip: string, sinceIso: string): Promise<string[]> {
  const d = await db();
  const row = await d.prepare(`SELECT failures FROM admin_lockouts WHERE ip = ?1`).bind(lockoutKey(ip)).first<{ failures: string }>();
  if (!row) return [];
  try {
    const all: unknown = JSON.parse(row.failures);
    return Array.isArray(all) ? all.filter((t): t is string => typeof t === "string" && t >= sinceIso) : [];
  } catch {
    return [];
  }
}

export async function saveFailures(ip: string, failures: string[]) {
  const d = await db();
  await d
    .prepare(`INSERT INTO admin_lockouts (ip, failures, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT (ip) DO UPDATE SET failures = excluded.failures, updated_at = excluded.updated_at`)
    .bind(lockoutKey(ip), JSON.stringify(failures.slice(-50)), new Date().toISOString())
    .run();
}

type UserRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  last_activity_at: string | null;
  file_count: number;
};
type ActivityRow = { id: string; user_id: string; document_name: string; action: string; created_at: string };

export async function overview(weekAgoIso: string) {
  const d = await db();
  const [users, recent, counts] = await d.batch<Record<string, unknown>>([
    d.prepare(
      `SELECT u.id, u.email, u.full_name, u.avatar_url, u.created_at, u.last_sign_in_at, u.last_activity_at,
              (SELECT COUNT(*) FROM documents x WHERE x.user_id = u.id) AS file_count
         FROM users u ORDER BY u.created_at DESC LIMIT 1000`,
    ),
    d.prepare(`SELECT id, user_id, document_name, action, created_at FROM activity ORDER BY created_at DESC LIMIT 30`),
    d
      .prepare(
        `SELECT (SELECT COUNT(*) FROM users) AS users,
                (SELECT COUNT(*) FROM users WHERE created_at >= ?1) AS new_users,
                (SELECT COUNT(*) FROM documents) AS files,
                (SELECT COUNT(*) FROM activity WHERE created_at >= ?1) AS actions`,
      )
      .bind(weekAgoIso),
  ]);
  const c = (counts?.results[0] ?? {}) as { users?: number; new_users?: number; files?: number; actions?: number };
  return {
    users: (users?.results ?? []) as unknown as UserRow[],
    recent: (recent?.results ?? []) as unknown as ActivityRow[],
    totals: { users: Number(c.users ?? 0), newUsers: Number(c.new_users ?? 0), files: Number(c.files ?? 0), actionsThisWeek: Number(c.actions ?? 0) },
  };
}
