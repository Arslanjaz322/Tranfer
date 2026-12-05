# Firebase in Transfer Set (login and Google Drive only)

The database is **Cloudflare D1**, not Firebase. Firebase is used for exactly two things:

| What | How |
| --- | --- |
| Login | Firebase Authentication: **Google** + **Email/Password** (email must be confirmed) |
| Google Drive | The Google sign-in (or a one-time "Connect Google Drive" for email users) hands the browser a Drive token for that user's own Drive. See `GOOGLE-DRIVE-SETUP.md`. |

The full step-by-step guide (Firebase, D1, GitHub, Cloudflare) is **`SETUP-GUIDE.md`**. The Firebase part in short:

1. Firebase console → **Add project** → **Project settings → General → Your apps → Web** → copy `apiKey`, `authDomain`, `projectId`, `appId`
   into the Cloudflare **build** variables `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
2. **Authentication → Sign-in method**: enable **Google** and **Email/Password**.
3. **Authentication → Settings → Authorized domains**: add your Cloudflare address (`tranfer-set.<subdomain>.workers.dev`) and any custom domain.
4. Enable the **Drive API** once for the same project (link in `GOOGLE-DRIVE-SETUP.md`).

No Firestore, no service-account key and no Firebase server secret are needed. The server only verifies each user's Firebase ID token
(`src/lib/firebase/verify.server.ts`, using Google's public keys and your project id), then reads/writes that user's rows in D1.

New email accounts must click the link in the confirmation email before they can sign in. Tell people to check spam.
