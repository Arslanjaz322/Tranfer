# Deploying Transfer Set on Cloudflare (Workers + D1, from GitHub)

Full walkthrough: **`SETUP-GUIDE.md`**. This page is the short reference.

## How it is deployed
- Hosting: a **Cloudflare Worker** with static assets, configured by `wrangler.jsonc`.
- Database: **Cloudflare D1**, bound to the Worker as `DB` (also in `wrangler.jsonc`).
- Source: your **GitHub** repository, connected in Workers & Pages → Create → Import a repository. Every push to `main` redeploys.

## Settings in the Cloudflare dashboard
- Project/Worker name: `tranfer-set` (must equal `name` in `wrangler.jsonc`)
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Node: 22 (set by `.node-version`)

### Build variables (Settings → Build → Variables and secrets; public values compiled into the site)
`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`

### Runtime secrets (Settings → Variables and secrets, type **Secret**)
`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` (any long random text)

### Database
`wrangler.jsonc` → `d1_databases[0].database_id` = your D1 Database ID. Tables come from `migrations/0001_init.sql`
(paste into D1 → Console, or `npm run db:migrate`).

## Owner panel
Open `https://<your-site>/admin`.
- "Owner panel isn't set up yet" → an `ADMIN_*` secret is missing.
- "Sign-in failed. Check the database connection" → D1 binding `DB` or the tables are missing; check `/api/keepalive`.
- A 404 means the deployed build does not contain the route: check the latest build is from your newest GitHub commit and finished.

## Logo
/admin → **Logo** tab → Choose image → Save logo. It is used in every page header and as the tab icon.

## Lockfile
There is no lockfile in the zip. Cloudflare installs fresh with npm. For repeatable builds, run `npm install` once locally
and commit the generated `package-lock.json`.
