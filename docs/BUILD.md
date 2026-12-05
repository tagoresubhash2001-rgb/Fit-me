# Building FitMe (web and Android)

Every build talks to the Firebase project **fit-me1** — the website, the web app at `/app` and the Android/iOS
apps — so one account sees the same data on the phone and the laptop.

## Which env file each build uses

| Command | Vite mode | Env file | Firebase |
|---|---|---|---|
| `npm run build` | production | `.env.production.local` | fit-me1 |
| `npm run build:android` | production | `.env.production.local`, then `npx cap sync android` | fit-me1 |
| `npm run dev` | development | `.env.development.local` (optional) | fit-me1, or emulators |
| `npx vite --mode emulators` | emulators | `.env.emulators` (in git) | local Emulator Suite |
| GitHub deploy / Android release workflows | production | written by `deploy/write-web-env.mjs dev` | fit-me1 |

The values come from `deploy/web-config.dev.json` (the fit-me1 web app). They are public identifiers that ship
inside every web page, not secrets. Real secrets (Gemini, Cashfree, RevenueCat, the release keystore) live only in
Google Secret Manager.

## The guard

`scripts/check-firebase-env.mjs` runs first in `npm run build`. If no env file sets the Firebase values it writes
`.env.production.local` from `deploy/web-config.dev.json`; then it stops the build if any `VITE_FIREBASE_*` value is
missing, a placeholder such as `demo-key`, or for a project other than fit-me1.

The Android release build has a second guard: Gradle task `checkWebFirebaseConfig` (runs before
`assembleRelease`/`bundleRelease`) fails if the web files copied into the app do not contain the fit-me1 config.
Without these, the app shows "Sign-in is not set up for this build yet".

## Android release APK

Use the GitHub workflow **Android release** (Actions → Android release → Run workflow). It builds the web app with
the fit-me1 config, signs the APK with the upload key from Secret Manager (`FITME_UPLOAD_KEYSTORE`,
`FITME_UPLOAD_KEYSTORE_PASSWORD`), checks that the key's SHA-1/SHA-256 are registered on the Firebase Android app,
runs the app on an Android emulator, uploads `releases/FitMe-v<version>.apk` to Storage and updates
`app_config/android`.

Locally (Windows): `npm ci`, `npm run build:android`, then in `android/`: `gradlew assembleRelease` with
`android/keystore.properties` pointing at your keystore (never committed).
