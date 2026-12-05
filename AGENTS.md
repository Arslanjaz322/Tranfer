<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- The original tool lives unchanged in `public/pdt/tool.html` and is embedded via same-origin iframe; the React app talks to it only through `window.PDT_BRIDGE` (appended script at the end of that file). Why: preserves every existing tool feature and template byte-for-byte.
- To update the tool from a new export, strip the host `toolStore`/fetch-proxy shim scripts at the top and re-append the bridge script. Why: the shim routes fetch to a parent window and breaks saving.
- Backend: Firebase Authentication (Google + email/password) in the browser; the database is Cloudflare D1 (binding `DB` in `wrangler.jsonc`, schema in `migrations/`). The browser never talks to the database: every read and write goes through server functions in `src/lib/data.functions.ts` -> `src/lib/data.server.ts`, which verify the Firebase ID token (`src/lib/firebase/verify.server.ts`, no service account needed) and only touch that user's rows through `src/lib/db/d1.server.ts`. Why: permissions, the file cap (one atomic INSERT ... WHERE COUNT < limit) and the activity history are enforced on the backend and cannot be faked from the browser. The binding reaches the code through `setRuntimeEnv` in `src/server.ts` (fallback: `cloudflare:workers`).
- Schema changes: add a new numbered file in `migrations/` (never edit an applied one) and apply it with `npm run db:migrate`.
- Password accounts count as signed out until the email is confirmed (`isUsableUser` in `src/integrations/firebase/client.ts`).
- Google sign-in requests the `drive.file` scope and keeps the access token for Google Drive records (`src/lib/google-signin.ts`, `src/lib/drive.ts`); email users connect Drive from the dashboard through Firebase `linkWithPopup` (`connectDrive` in `src/lib/google-signin.ts`). No Google client ID or Google Identity Services script is used.
- Owner panel (`/admin`) uses `ADMIN_USERNAME`/`ADMIN_PASSWORD` secrets and an HMAC-signed HttpOnly cookie (`src/lib/admin-session.server.ts`); no owner accounts in the database; failed attempts are kept in D1 table `admin_lockouts` (`src/lib/admin-data.server.ts`). Why: no public admin registration.
- Shared templates are stored by `src/routes/pdt.api.config.ts` as the exact JSON text the tool sends (public GET, owner-only PUT), split into pieces in D1 table `site_chunks` (`src/lib/site-data.server.ts`). Why: the tool verifies saves by comparing JSON text byte-for-byte.
- Saved files store only the tool's fill state (`fillOnly`, no `doc` pages). The per-account file cap and `filled_count` (non-empty form fields) are enforced in `src/lib/data.server.ts`, with the shared constants in `src/lib/file-rules.ts`. Why: storage limits must hold on the backend, not just in the UI.
- Home page texts live in D1 table `site_kv` (key `home`) as JSON, read publicly via `getHomeContent` and saved only by the owner panel via `saveHomeContent` (`src/lib/home.functions.ts`); `normalizeHome` falls back to defaults per field. Why: the owner edits the welcome page without code changes and a bad save can never blank the page.
- Tool look (name, green theme, print window design) is changed only by the appended `#ts-theme` style block at the end of `public/pdt/tool.html`, never by editing the tool's controls or logic. Why: print and template settings must keep working exactly as before.
