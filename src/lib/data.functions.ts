import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireFirebaseAuth } from "@/integrations/firebase/auth-middleware";

/**
 * Every read and write of a user's own data goes through these server functions (the browser never talks
 * to the database). The server checks who is calling (Firebase ID token), enforces the limits and writes
 * the history. Expected problems come back as { ok: false, error } so the screen can show a friendly message.
 * Reads use POST so that answers containing personal data are never cached.
 */

const id = z.string().regex(/^[0-9a-f-]{36}$/i);

export const ensureProfile = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .handler(async ({ context }) => {
    const { ensureUserProfile } = await import("./data.server");
    return ensureUserProfile(context.userId, context.claims);
  });

export const saveProfileName = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d) => z.object({ fullName: z.string().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { updateProfileName } = await import("./data.server");
    return updateProfileName(context.userId, data.fullName);
  });

export const saveDriveStatus = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d) => z.object({ connected: z.boolean(), email: z.string().max(320).nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    const { setDriveStatus } = await import("./data.server");
    return setDriveStatus(context.userId, data.connected, data.email);
  });

export const createDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d) => z.object({ name: z.string().max(500), data: z.unknown() }).parse(d))
  .handler(async ({ data, context }) => {
    const { createDocument } = await import("./data.server");
    return createDocument(context.userId, data.name, data.data);
  });

export const saveDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d) => z.object({ id, data: z.unknown() }).parse(d))
  .handler(async ({ data, context }) => {
    const { saveDocumentContent } = await import("./data.server");
    return saveDocumentContent(context.userId, data.id, data.data);
  });

export const renameDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d) => z.object({ id, name: z.string().max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const { renameDocument } = await import("./data.server");
    return renameDocument(context.userId, data.id, data.name);
  });

export const deleteDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeDocument } = await import("./data.server");
    return removeDocument(context.userId, data.id);
  });

/* ---------------------------------------------------------------- reads (own data only) */

export const listFilesFn = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .handler(async ({ context }) => {
    const { listDocuments } = await import("./data.server");
    return listDocuments(context.userId);
  });

export const listActivityFn = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d) => z.object({ max: z.number().int().min(1).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { listActivity } = await import("./data.server");
    return listActivity(context.userId, data.max);
  });

export const getProfileFn = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .handler(async ({ context }) => {
    const { readProfile } = await import("./data.server");
    return readProfile(context.userId);
  });

export const getFileFn = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const { readDocument } = await import("./data.server");
    return readDocument(context.userId, data.id);
  });
