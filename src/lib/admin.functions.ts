import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";

import {
  ADMIN_COOKIE,
  LOCKOUT_MINUTES,
  adminCookieOptions,
  clientIp,
  createAdminToken,
  credentialsMatch,
  isLockedOut,
  readAdminEnv,
  requestIsAdmin,
} from "./admin-session.server";

export const adminStatus = createServerFn({ method: "GET" }).handler(async () => {
  return { configured: !!readAdminEnv(), authorized: await requestIsAdmin() };
});

export const adminLogin = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ username: z.string().min(1).max(200), password: z.string().min(1).max(500) }).parse(d))
  .handler(async ({ data }) => {
    const env = readAdminEnv();
    if (!env) return { ok: false as const, error: "Owner login isn't set up yet." };

    const { recentFailures, saveFailures } = await import("./admin-data.server");
    // One small record per address holds its recent failed attempts.
    const ip = clientIp(getRequest().headers);
    const since = new Date(Date.now() - LOCKOUT_MINUTES * 60_000).toISOString();
    let recent: string[] = [];
    try {
      recent = await recentFailures(ip, since);
    } catch {
      return { ok: false as const, error: "Sign-in failed. Check the database connection (D1 binding DB)." };
    }
    if (isLockedOut(recent.length)) {
      return { ok: false as const, error: `Too many attempts. Try again in ${LOCKOUT_MINUTES} minutes.` };
    }

    const ok = await credentialsMatch(env, data.username.trim(), data.password);
    if (!ok) {
      await saveFailures(ip, [...recent, new Date().toISOString()]).catch(() => undefined);
      await new Promise((r) => setTimeout(r, 500));
      return { ok: false as const, error: "Wrong username or password." };
    }
    setCookie(ADMIN_COOKIE, await createAdminToken(env), adminCookieOptions);
    return { ok: true as const };
  });

export const adminLogout = createServerFn({ method: "POST" }).handler(async () => {
  deleteCookie(ADMIN_COOKIE, { ...adminCookieOptions, maxAge: 0 });
  return { ok: true };
});

export const adminOverview = createServerFn({ method: "GET" }).handler(async () => {
  if (!(await requestIsAdmin())) throw new Error("Unauthorized");
  const { overview } = await import("./admin-data.server");
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const { users, recent, totals } = await overview(weekAgo);

  const list = users.map((u) => ({
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    avatar_url: u.avatar_url,
    joined_at: u.created_at ?? "",
    last_sign_in_at: u.last_sign_in_at,
    file_count: Number(u.file_count ?? 0),
    last_activity_at: u.last_activity_at,
  }));
  const emailOf = new Map(list.map((u) => [u.id, u.full_name || u.email || "Unknown user"]));
  return {
    totals,
    users: list,
    recent: recent.map((a) => ({
      id: a.id,
      user_id: a.user_id,
      document_name: a.document_name,
      action: (a.action || "saved") as "created" | "saved" | "renamed" | "deleted",
      created_at: a.created_at,
      who: emailOf.get(a.user_id) ?? "Removed user",
    })),
  };
});
