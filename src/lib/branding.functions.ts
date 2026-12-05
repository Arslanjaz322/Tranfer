import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { isLogoDataUrl, LOGO_MAX_CHARS } from "./branding";

/** Public: tells every page whether a custom logo exists (and its version for caching). Never throws. */
export const getBranding = createServerFn({ method: "GET" }).handler(async (): Promise<{ version: string | null }> => {
  try {
    const { readBranding } = await import("./site-data.server");
    const { logo, updatedAt } = await readBranding();
    return { version: logo ? updatedAt : null };
  } catch {
    return { version: null };
  }
});

/** Owner only: replace the logo (data URL) or remove it (null). */
export const saveBranding = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ logo: z.string().max(LOGO_MAX_CHARS).nullable() }).parse(d))
  .handler(async ({ data }): Promise<{ version: string | null }> => {
    const { requestIsAdmin } = await import("./admin-session.server");
    if (!(await requestIsAdmin())) throw new Error("Owner sign-in required");
    if (data.logo !== null && !isLogoDataUrl(data.logo)) throw new Error("Please use a PNG, JPG or WebP image.");
    const { writeBranding } = await import("./site-data.server");
    const now = new Date().toISOString();
    try {
      await writeBranding(data.logo, now);
    } catch {
      throw new Error("Could not save the logo. Check the database connection (D1 binding DB).");
    }
    return { version: data.logo ? now : null };
  });
