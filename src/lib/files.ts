import { queryOptions } from "@tanstack/react-query";

import { waitForAuthUser } from "@/integrations/firebase/client";
import {
  createDocumentFn,
  deleteDocumentFn,
  getFileFn,
  getProfileFn,
  listActivityFn,
  listFilesFn,
  renameDocumentFn,
  saveDocumentFn,
  saveProfileName,
} from "@/lib/data.functions";
import { canSaveAnotherFile, filledLabel, MAX_FILES, validateFileName } from "@/lib/file-rules";

export { canSaveAnotherFile, filledLabel, MAX_FILES, validateFileName };

/**
 * Reading and writing: always through server functions in data.functions.ts. They check the Firebase
 * sign-in on the server, only ever touch the caller's own rows in the Cloudflare D1 database, and enforce the limits.
 */

export type FileSummary = {
  id: string;
  name: string;
  filled_count: number;
  created_at: string;
  updated_at: string;
};

export type ActivityItem = {
  id: string;
  document_id: string | null;
  document_name: string;
  action: "created" | "saved" | "renamed" | "deleted";
  details: string | null;
  created_at: string;
};

async function requireSignedIn(): Promise<void> {
  const user = await waitForAuthUser();
  if (!user) throw new Error("Please sign in again.");
}

const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);

export const filesQuery = () =>
  queryOptions({
    queryKey: ["files"],
    queryFn: async (): Promise<FileSummary[]> => {
      await requireSignedIn();
      const rows = await listFilesFn();
      return rows.map((x) => ({
        id: x.id,
        name: str(x.name),
        filled_count: Number(x.filled_count ?? 0),
        created_at: str(x.created_at),
        updated_at: str(x.updated_at),
      }));
    },
  });

export const activityQuery = (max = 200) =>
  queryOptions({
    queryKey: ["activity", max],
    queryFn: async (): Promise<ActivityItem[]> => {
      await requireSignedIn();
      const rows = await listActivityFn({ data: { max } });
      return rows.map((x) => ({
        id: x.id,
        document_id: typeof x.document_id === "string" ? x.document_id : null,
        document_name: str(x.document_name),
        action: str(x.action, "saved") as ActivityItem["action"],
        details: typeof x.details === "string" ? x.details : null,
        created_at: str(x.created_at),
      }));
    },
  });

export type Profile = { id: string; email: string | null; full_name: string | null; avatar_url: string | null; created_at: string | null };

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId],
    queryFn: async (): Promise<Profile | null> => {
      try {
        const x = await getProfileFn();
        if (!x) return null;
        return {
          id: userId,
          email: typeof x.email === "string" ? x.email : null,
          full_name: typeof x.full_name === "string" && x.full_name ? x.full_name : null,
          avatar_url: typeof x.avatar_url === "string" ? x.avatar_url : null,
          created_at: typeof x.created_at === "string" ? x.created_at : null,
        };
      } catch {
        return null; // the account page still works from the sign-in details
      }
    },
  });

export async function getFile(id: string) {
  await requireSignedIn();
  const x = await getFileFn({ data: { id } });
  if (!x) return null;
  let data: unknown = {};
  try {
    data = JSON.parse(str(x.data_json, "{}"));
  } catch {
    /* unreadable file: open it empty rather than failing */
  }
  return { id: x.id, name: str(x.name), data, filled_count: Number(x.filled_count ?? 0), updated_at: str(x.updated_at) };
}

/** Server functions report expected problems as { ok: false, error }; turn those into thrown errors. */
function unwrap<T extends { ok: boolean }>(res: T): Extract<T, { ok: true }> {
  if (!res.ok) throw new Error((res as { error?: string }).error || "Something went wrong. Please try again.");
  return res as Extract<T, { ok: true }>;
}

export async function createFile(name: string, data: unknown) {
  const r = unwrap(await createDocumentFn({ data: { name, data } }));
  return { id: r.id, name: r.name };
}

export async function updateFileContent(id: string, data: unknown) {
  unwrap(await saveDocumentFn({ data: { id, data } }));
}

export async function renameFile(id: string, name: string) {
  unwrap(await renameDocumentFn({ data: { id, name } }));
}

export async function deleteFile(id: string) {
  unwrap(await deleteDocumentFn({ data: { id } }));
}

export async function updateProfileName(_userId: string, fullName: string) {
  unwrap(await saveProfileName({ data: { fullName } }));
}

export function suggestFileName(form: Record<string, string> | undefined, now = new Date()) {
  const plot = form?.["plot_no"]?.trim();
  const sector = form?.["sector"]?.trim();
  const seller = form?.["seller_name"]?.trim();
  const parts = [plot && `Plot ${plot}`, sector && `Sector ${sector}`, seller].filter(Boolean);
  if (parts.length) return parts.join(" · ").slice(0, 120);
  return `Untitled document – ${now.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
}

export const ACTION_LABEL: Record<ActivityItem["action"], string> = {
  created: "Created",
  saved: "Saved changes to",
  renamed: "Renamed",
  deleted: "Deleted",
};

export function errorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string" && e.message) return e.message;
  return fallback;
}
