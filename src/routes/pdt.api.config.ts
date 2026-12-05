import { createFileRoute } from "@tanstack/react-router";

import { requestIsAdmin } from "@/lib/admin-session.server";

/**
 * Shared template store used by the embedded tool (public/pdt/tool.html calls ./api/config).
 * GET is public (everyone sees the owner's templates). PUT requires the owner-panel session.
 * Pages/categories are stored as the exact JSON text the tool sent, so its read-back check matches byte-for-byte.
 * (Stored in Cloudflare D1 in pieces, because one D1 row holds at most 2 MB.)
 */
const MAX_BYTES = 25_000_000;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const asText = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v ?? []));

export const Route = createFileRoute("/pdt/api/config")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { readConfig } = await import("@/lib/site-data.server");
          const cfg = await readConfig();
          if (!cfg) return json({ rev: 0, pages: [], cats: [] });
          const body = `{"rev":${Number(cfg.rev) || 0},"pages":${asText(cfg.pagesText)},"cats":${asText(cfg.catsText)}}`;
          return new Response(body, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
        } catch {
          return json({ error: "Templates are unavailable right now." }, 503);
        }
      },
      PUT: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: "Forbidden" }, 403);
        if (request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Forbidden" }, 403);
        if (!(await requestIsAdmin())) return json({ error: "Owner sign-in required" }, 401);

        const raw = await request.text();
        if (raw.length > MAX_BYTES) return json({ error: "Templates are too large" }, 413);
        let body: { pages?: unknown; cats?: unknown; rev?: unknown };
        try {
          body = JSON.parse(raw);
        } catch {
          return json({ error: "Invalid data" }, 400);
        }
        if (!Array.isArray(body.pages) || !body.pages.length || !Array.isArray(body.cats)) {
          return json({ error: "Invalid data" }, 400);
        }
        const pagesText = JSON.stringify(body.pages);
        if (/<script|<iframe|javascript:/i.test(pagesText)) return json({ error: "Pages contain unsafe code" }, 400);

        try {
          const { readConfigMeta, writeConfig } = await import("@/lib/site-data.server");
          const cur = await readConfigMeta();
          const curRev = cur?.rev ?? 0;
          if (Number(body.rev ?? 0) !== curRev) return json({ error: "Newer changes exist", rev: curRev }, 409);
          const next = curRev + 1;
          await writeConfig(cur, next, pagesText, JSON.stringify(body.cats));
          return json({ rev: next });
        } catch {
          return json({ error: "Could not save templates" }, 500);
        }
      },
    },
  },
});
