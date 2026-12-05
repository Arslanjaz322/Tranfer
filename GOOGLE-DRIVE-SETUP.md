# Google Drive for every user – setup (no Google Cloud Console work, free)

**Records** are saved into each signed-in user's **own Google Drive**, in a folder called `Transfer Set Records`
(each record is a sub-folder). Nothing is stored on your servers, so it costs you nothing and uses the user's own storage.
The app asks only for the `drive.file` permission, so it can see just the files it created itself.

## What changed
Drive access now comes from **Firebase Authentication itself**:
- No separate OAuth client, no consent-screen editing, no `VITE_GOOGLE_CLIENT_ID`.
- **Continue with Google**: one Google screen gives sign-in *and* Drive access. The folder is created automatically.
- **Email sign-up**: the Dashboard shows **Connect Google Drive**. The user picks a Google account once; Firebase links it
  to their login (a Firebase popup, no extra setup).
- The Drive connection lasts about an hour per browser session; the app then shows *Reconnect* (one click).

## Setup: everything happens in the Firebase console, plus one switch
1. Do the Firebase steps in `FIREBASE-SETUP.md` / `SETUP-GUIDE.md` (project, **Google** + **Email/Password** sign-in, authorized domains). The database is Cloudflare D1; no Firestore is needed.
2. **Enable the Drive API once** (a Google project switch, not a Cloud Console setup):
   open <https://console.developers.google.com/apis/api/drive.googleapis.com/overview> while signed in with the
   Google account that owns the Firebase project, pick your Firebase project at the top, and press **Enable**.
   Firebase projects are Google projects, so this is the same project. Without this, saving shows "Drive API has not been used".
3. **Authorized domains**: Firebase -> Authentication -> Settings -> Authorized domains -> add your Cloudflare address
   (`tranfer-set.<your-subdomain>.workers.dev`) and any custom domain (`localhost` is already allowed).
4. Redeploy. There is nothing else to add: no extra variable for Drive.

## Using it
Sign in -> **Records** -> *Save record*.
- Save a record with a **name**, **date**, optional notes, and any number of images / PDFs (25 MB each).
- Open a record to **download** one file or all files, **share** a file or the whole record, edit it, rename its files, or delete it
  (deleted items go to the Drive bin, so they can be restored).
- **Share** creates an "anyone with the link can view" link, with buttons for WhatsApp, Telegram, Facebook, X,
  LinkedIn, Email, your phone's share sheet, or an invite to a specific Google email. *Stop sharing* makes it private again.

## Good to know
- Google may show "Google hasn't verified this app" on the consent screen because Firebase uses its default consent screen.
  Users press **Advanced -> Continue**. `drive.file` is a low-risk scope. Adding your app name, logo and support email in
  Firebase -> Project settings -> General -> *Public-facing name* / *Support email* makes the screen look more trustworthy.
- If a Google account is already used by another Transfer Set login, linking fails with a clear message: pick another Google account.
- Each user's records live in that user's Drive, so storage space is theirs, not yours.
