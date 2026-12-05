/** Rules for saved files, shared by the browser (friendly messages) and the server (enforcement). */

/** Each account can keep this many saved files. */
export const MAX_FILES = 10;
export const MAX_NAME_LENGTH = 120;
/** A D1 row holds at most 2 MB, so a saved file's details are capped well below that. */
export const MAX_DATA_BYTES = 900_000;

export function validateFileName(name: string): string | null {
  const n = name.trim();
  if (!n) return "Please enter a file name.";
  if (n.length > MAX_NAME_LENGTH) return `File names can be at most ${MAX_NAME_LENGTH} characters.`;
  return null;
}

/** Only the filled-in work is stored; generated pages are rebuilt by the tool when a file opens. */
export function stripGenerated(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const { doc, ...rest } = data as Record<string, unknown>;
  void doc;
  return rest;
}

/** Number of non-empty form fields ("3 details filled"). */
export function countFilled(data: Record<string, unknown>): number {
  const form = data["form"];
  if (!form || typeof form !== "object" || Array.isArray(form)) return 0;
  let n = 0;
  for (const v of Object.values(form as Record<string, unknown>)) {
    const text = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v);
    if (text.trim() !== "") n++;
  }
  return n;
}

export const LIMIT_MESSAGE = `You can save up to ${MAX_FILES} files. Delete a file to save a new one.`;

/** "3 details filled" — files keep only the filled-in details, never the generated pages. */
export function filledLabel(n: number) {
  return `${n} detail${n === 1 ? "" : "s"} filled`;
}

export function canSaveAnotherFile(count: number) {
  return count < MAX_FILES;
}
