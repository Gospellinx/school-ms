# LearnPeak on the Google Play Store

The Android app is a **Trusted Web Activity (TWA)**: a small Android shell that opens the LearnPeak
web app full screen, with no browser bar. Every web update reaches the app at once, with no new
Play Store release. Offline score entry and attendance keep working because the web app is already
an installable PWA (`apps/web/public/manifest.webmanifest`, `sw.js`).

## One-time setup

1. Put the web app on its live domain over HTTPS. `twa-manifest.json` assumes `app.learnpeak.ng`;
   change `host`, `iconUrl`, `maskableIconUrl`, `webManifestUrl` and `fullScopeUrl` if it differs.
2. Install the tools: Node 18+, a JDK 17 and the Android SDK, then `npm i -g @bubblewrap/cli`.
3. In this folder run `bubblewrap init --manifest https://<your-domain>/manifest.webmanifest`
   (or `bubblewrap update` to use the `twa-manifest.json` here), then `bubblewrap build`.
   This makes `app-release-bundle.aab` and a signing key. Keep the key and its password safe and
   out of git.
4. Create the app in Google Play Console (package `ng.learnpeak.app`), upload the `.aab`, and turn
   on Play App Signing.
5. Copy the **SHA-256 certificate fingerprint** from Play Console > Test and release > App integrity
   > App signing. Set these on the web server and redeploy:

   ```
   ANDROID_PACKAGE_NAME=ng.learnpeak.app
   ANDROID_SHA256_FINGERPRINTS=AB:CD:...   # several allowed, comma separated (add the upload key too)
   ```

   `https://<your-domain>/.well-known/assetlinks.json` then serves the link Android checks. If it
   is missing or wrong, the app still works but shows a browser bar at the top.
6. Fill in the store listing (screenshots from `/mnt/project-files/school-operations/` work), the
   privacy policy link (`/s/<school>/privacy` explains school data; add a LearnPeak-wide policy
   page before release), the Data safety form, and content rating. Start with an internal test
   track before production.

## Releasing an update

Web changes need no release. Only bump `appVersionCode` and rebuild when the icon, name, colours,
shortcuts or Android settings change.
