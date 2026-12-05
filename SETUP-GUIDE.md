# Transfer Set: setup guide (Firebase login + Google Drive, Cloudflare D1 database, GitHub → Cloudflare)

| Part | Service |
| --- | --- |
| Login (Google + email/password) | **Firebase Authentication** |
| Google Drive (records, images, PDFs) | **Firebase sign-in** gives each user access to *their own* Drive (no extra Google setup) |
| Database (saved files, history, profiles, owner data, templates, logo) | **Cloudflare D1** |
| Hosting | **Cloudflare Workers**, deployed automatically from **GitHub** |

You no longer need Firestore or a Firebase service-account key. Everything is free at normal volumes
(Firebase Spark plan, Cloudflare free plan).

Do the steps in order. Total time: about 25 minutes.

---

## Step 1. Firebase: login + Google Drive

1. <https://console.firebase.google.com> → **Add project** (Analytics not needed).
2. **Project settings (gear) → General → Your apps → Web (`</>`)** → register an app (do not enable Hosting).
   Keep the four values on the screen; you need them in step 5:
   `apiKey`, `authDomain`, `projectId`, `appId`.
3. **Build → Authentication → Get started → Sign-in method**: enable **Google** (pick a support email) and
   **Email/Password** (leave "Email link" off).
4. **Enable the Drive API once** (this is what lets users save to their own Drive):
   open <https://console.developers.google.com/apis/api/drive.googleapis.com/overview>, choose your Firebase project at the top, press **Enable**.
5. Do **not** create a Firestore database. It is not used.

You will add the website address to Firebase's *Authorized domains* in step 7, once Cloudflare has given you the address.

## Step 2. GitHub: put the project in a repository

1. <https://github.com/new> → create an empty **private** repository (for example `tranfer-set`).
2. Upload this project's files to it. With Git installed, open a terminal in the project folder:
   ```sh
   git init
   git add .
   git commit -m "Transfer Set: Firebase auth + Cloudflare D1"
   git branch -M main
   git remote add origin https://github.com/<your-name>/tranfer-set.git
   git push -u origin main
   ```
   (Or use GitHub → **Add file → Upload files** and drag the whole contents of the folder in.)
3. Never upload a `.env` file. It is already ignored by `.gitignore`.

## Step 3. Cloudflare D1: create the database

1. <https://dash.cloudflare.com> → **Storage & databases → D1 SQL database → Create database**.
   Name: `transfer-set-db`. Create.
2. On the database page, copy the **Database ID** (a long code like `3f1c...`).
3. Open the **Console** tab of the database, paste the **entire content of `migrations/0001_init.sql`** and press **Execute**.
   You should see the tables `users`, `documents`, `activity`, `site_kv`, `site_config`, `site_chunks`, `admin_lockouts`
   under the **Tables** tab. (If the console complains about multiple statements, run the file one `CREATE` at a time,
   or use the command line: `npx wrangler d1 migrations apply DB --remote`.)
4. In GitHub, open **`wrangler.jsonc`** → pencil icon → replace `PASTE-YOUR-D1-DATABASE-ID-HERE` with the Database ID → **Commit changes**.
   Keep `"binding": "DB"` exactly as it is.

## Step 4. Cloudflare Workers: connect GitHub

1. Cloudflare dashboard → **Workers & Pages → Create → Import a repository** (Connect to Git) → authorise GitHub → pick your repository.
2. Project name: **`tranfer-set`** (it must match `"name"` in `wrangler.jsonc`; if you want another name, change it in both places).
3. Build settings:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
   - Root directory: leave empty.
4. Before the first deploy, open **Settings → Build → Variables and secrets** (these are the *build* variables) and add the four Firebase
   values from step 1. They are public values that get compiled into the site:

   | Name | Value |
   | --- | --- |
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` (like `your-project.firebaseapp.com`) |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

5. Save and deploy. The first build takes a few minutes.

## Step 5. Owner-panel secrets (runtime)

Worker → **Settings → Variables and secrets → Add**. Choose the type **Secret** for all three (secrets survive every redeploy):

| Name | Value |
| --- | --- |
| `ADMIN_USERNAME` | the owner user name you want |
| `ADMIN_PASSWORD` | a strong password |
| `ADMIN_SESSION_SECRET` | any long random text (40+ characters) |

Then **Deployments → retry/redeploy** (or push any small commit).

## Step 6. Check the database is connected

Open `https://tranfer-set.<your-subdomain>.workers.dev/api/keepalive`:

- `{"ok":true,...}` → the database is connected and the tables exist.
- `{"ok":false}` (503) → the D1 binding `DB` is missing/wrong (check `database_id` in `wrangler.jsonc`) or step 3.3 was not done.

## Step 7. Tell Firebase the website address

Firebase → **Authentication → Settings → Authorized domains → Add domain**: add
`tranfer-set.<your-subdomain>.workers.dev` (and your own domain if you add one in Cloudflare → Worker → Settings → Domains & Routes).
Without this, login says "This website address isn't allowed".

Optional: **Authentication → Templates → Password reset → Customize action URL** =
`https://<your-site>/reset-password` (the app then shows its own "Set a new password" page).

## Step 8. Quick test

1. Open the site → **Continue with Google** → you reach the tool. The Dashboard shows no "Connect Google Drive" card.
2. Save a file in the tool → **My files** lists it; **Activity** shows "Created".
3. **Records** → *Save record* with an image → it appears in your Google Drive in the folder `Transfer Set Records`.
4. Sign out → **Create account** with an email → confirm it from the email → sign in → Dashboard → **Connect Google Drive** (once).
5. `/admin` → sign in with the owner user/password → Users and Latest activity show the accounts.

From now on every `git push` to `main` rebuilds and redeploys automatically.

---

## Changing the database later
Add a new numbered file in `migrations/` (for example `0002_add_something.sql`) and run `npm run db:migrate`
(needs `npx wrangler login` once), or paste the SQL in the D1 **Console**.

## Run it on your computer (optional)
```sh
npm install
cp .env.example .env                 # fill the VITE_FIREBASE_* values
printf 'ADMIN_USERNAME=owner\nADMIN_PASSWORD=change-me\nADMIN_SESSION_SECRET=%s\n' "$(openssl rand -hex 24)" > .dev.vars
npm run db:migrate:local             # creates the tables in a local test database
npm run preview:worker               # builds and runs the Worker locally with the local D1
```
`npm run dev` alone starts the screens but has no database, so saving/files will not work there; use `preview:worker`.
Firebase already allows `localhost` for login, so nothing extra is needed there.

## Limits (free plans)
- D1 free: 5 GB storage, 5 million row reads and 100,000 row writes per day. This app uses a handful per visit.
- One saved file's details are capped at about 900 KB; normal files are a few KB. The 10-file limit per account is enforced atomically.
- Templates are stored in 300,000-character pieces; very large template sets mean more reads when the tool opens.
- The owner panel lists up to 1,000 users.
- Old data from the earlier Firestore version is **not** copied automatically (people sign in again and save again).
  Google Drive records are unaffected: they live in each user's Drive.

## Troubleshooting
| Message / symptom | Fix |
| --- | --- |
| Build fails: `database_id` / "Invalid" | Step 3.4: paste the real D1 Database ID into `wrangler.jsonc`. |
| `/api/keepalive` → `ok:false` | Binding name must be exactly `DB`; run the SQL from step 3.3. |
| "Sign-in failed. Check the database connection" in /admin | Same as above. |
| "Owner panel isn't set up yet" | One of the three `ADMIN_*` secrets is missing; redeploy after adding. |
| Login: "This website address isn't allowed" | Step 7 (Authorized domains). |
| "Firebase isn't set up yet" on the login page | The `VITE_FIREBASE_*` values must be **build** variables (step 4.4); redeploy afterwards. |
| Saving a record: "Drive API has not been used" | Step 1.4 (enable the Drive API). |
| Google says "hasn't verified this app" | Normal for Firebase's default consent screen: **Advanced → Continue**. Set a public app name and support email in Firebase → Project settings. |
