import { createFileRoute } from "@tanstack/react-router";

/**
 * Health check for uptime monitors. Runs one tiny query on the Cloudflare D1 database and returns no data.
 * `ok: false` (503) means the D1 binding named DB is missing or the tables have not been created yet.
 */
export const Route = createFileRoute("/api/keepalive")({
  server: {
    handlers: {
      GET: async () => {
        const headers = { "content-type": "application/json", "cache-control": "no-store" };
        try {
          const { readHomeJson } = await import("@/lib/site-data.server");
          await readHomeJson();
          return new Response(JSON.stringify({ ok: true, at: new Date().toISOString() }), { headers });
        } catch {
          return new Response(JSON.stringify({ ok: false }), { status: 503, headers });
        }
      },
    },
  },
});
