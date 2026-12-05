import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { DEFAULT_HOME, HOME_FIELD_MAX, HOME_FIELDS, normalizeHome, type HomeContent } from "./home-content";

/** Public: anyone can read the home page texts. Falls back to the defaults when nothing is saved or Firebase is unreachable. */
export const getHomeContent = createServerFn({ method: "GET" }).handler(async (): Promise<HomeContent> => {
  try {
    const { readHomeJson } = await import("./site-data.server");
    const saved = await readHomeJson();
    return saved ? normalizeHome(saved) : DEFAULT_HOME;
  } catch {
    return DEFAULT_HOME;
  }
});

export const homeContentQuery = () =>
  queryOptions({ queryKey: ["home-content"], queryFn: () => getHomeContent(), staleTime: 60_000 });

const homeSchema = z.object(
  Object.fromEntries(HOME_FIELDS.map((k) => [k, z.string().max(HOME_FIELD_MAX)])) as Record<keyof HomeContent, z.ZodString>,
);

/** Owner only: saves the home page texts for every visitor. */
export const saveHomeContent = createServerFn({ method: "POST" })
  .inputValidator((d) => homeSchema.parse(d))
  .handler(async ({ data }) => {
    const { requestIsAdmin } = await import("./admin-session.server");
    if (!(await requestIsAdmin())) throw new Error("Owner sign-in required");
    const content = normalizeHome(data);
    const { writeHomeJson } = await import("./site-data.server");
    try {
      await writeHomeJson(content);
    } catch {
      throw new Error("Could not save the home page.");
    }
    return content;
  });
