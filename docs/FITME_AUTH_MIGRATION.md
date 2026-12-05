# FitMe sign-in: guest entry, Google sign-in root cause, and account linking

Status: Phase 0 (version 2.2.0), 5 December 2026.
Owner decision (Dec 2026): customers start as **guests** (Firebase Anonymous Auth, no password). Google sign-in is
**hidden, not deleted**, until it works on the website and in the Android app.

## 1. What customers see now

| Screen | What happens | Code |
|---|---|---|
| Sign-in screen | One main button: **Get started** (guest). A second button, **I already have an account**, shows email and phone sign-in (and Apple on iPhone). No Google button. | `src/features/auth/SignInScreen.tsx` |
| Onboarding | 1 Welcome + language, 2 optional email, 3 consent (required: health data + privacy policy), 4-8 profile (each step has **Skip for now**), 9 targets | `src/features/onboarding/Onboarding.tsx` |
| Skipped profile | Saved with general targets (2,000 kcal reference, labelled "These are general targets" on Home, with **Add my details**). No BMI/BMR/TDEE is invented. | `generalTargets()` in `src/domain/calculators.ts`, `HomeScreen.tsx` |
| Settings | Shows "Guest profile on this device" and the contact email (or "No contact email") | `SettingsScreen.tsx` |
| Sign out (guest) | Warning first: a guest profile cannot be opened again after signing out. "Stay signed in" is the main button. | `src/features/auth/GuestSignOut.tsx` |
| Errors | Every Firebase error goes through `authErrorKey()` to a friendly sentence; the technical error is logged with `reportError` (no personal data). Guest sign-in switched off in Firebase shows "Starting without an account is not available right now..." | `src/data/auth.ts` |

### Data stored for a guest

- `users/{uid}`: the profile. Optional `contactEmail` (lower case) with `emailVerified: false`. An unverified email
  is **not** an account and is never used to sign in. `targetsSource: 'general' | 'personal'`.
- `users/{uid}/settings/consents`: `{ health, privacy, version: '2026-12', acceptedAt }`.
- Everything else as for any user, under `users/{uid}/...`, owner-only by Security Rules.
- Rules: the client can never set `emailVerified: true`, and `contactEmail` must look like an email
  (`validContact()` in `firestore.rules`). Tests: `tests/rules/firestore.rules.test.ts` "guest (anonymous) accounts".

### Persistence

- Web: `initializeAuth` with IndexedDB persistence (`src/lib/firebase.ts`). Verified: the guest session survives a
  reload (`e2e/guest-auth.cjs`).
- Android (Capacitor): the same JS SDK runs inside the WebView with IndexedDB persistence. The Android emulator test
  `e2e/android/smoke.sh` checks "guest session kept after restart". A real phone check is in the device checklist.
- The guest identity is lost if the user clears the app's storage, uninstalls, or signs out. This is why the app
  warns before a guest signs out, and why linking (section 4) matters.

### Switches

- `appConfig/features.googleSignIn` (admin: Settings > Features > "Sign in with Google"), **off by default**.
- Build setting `VITE_AUTH_GOOGLE_ENABLED=true` also shows the button (for testing a build).
- Anonymous sign-in in the Firebase project is switched on by the deploy job "Auth settings (guest sign-in)"
  (`functions/src/scripts/auth-setup.ts`, run from `.github/workflows/deploy.yml`). If the deploy account cannot
  change it, the job writes BLOCKED with the console steps: Firebase console > Authentication > Sign-in method >
  Add new provider > Anonymous > Enable > Save.

## 2. Google sign-in: root cause analysis

Checked in code and configuration on 5 December 2026. The deploy job also prints the live Auth settings (authorized
domains, providers, Android SHA fingerprints) to the GitHub run summary; results are copied to `FITME_PROGRESS.md`.

### Web (https://fit-me1.web.app)

| Check | Finding |
|---|---|
| Auth domain | `VITE_FIREBASE_AUTH_DOMAIN = fit-me1.firebaseapp.com` (`deploy/web-config.dev.json`), but the app runs on `fit-me1.web.app`. |
| Flow | Popup first; falls back to **redirect** when the popup is blocked (`popupOrRedirect` in `src/data/auth.ts`). |
| Why it fails | The redirect flow stores its state on the auth domain. Because the auth domain (`firebaseapp.com`) is a different site from the app (`web.app`), browsers that partition third-party storage (Safari 16.1+, Firefox, Chrome with third-party cookie limits, and in-app browsers like Instagram/WhatsApp) lose that state, so the user comes back signed out. Popups work on most desktop browsers but are blocked or unreliable in in-app browsers and some mobile browsers. Firebase documents this ("Best practices for using signInWithRedirect on browsers that block third-party storage access"). |
| Also needed | `fit-me1.web.app` and any custom domain must be in Auth > Settings > Authorized domains (the deploy job prints the list). |
| Permanent fix | Use the app's own domain as auth domain: set `VITE_FIREBASE_AUTH_DOMAIN=fit-me1.web.app` (Firebase Hosting already serves `/__/auth/handler` on it), add `https://fit-me1.web.app/__/auth/handler` to the Google OAuth web client's "Authorized redirect URIs" in Google Cloud console > APIs & Services > Credentials, keep `fit-me1.web.app` in authorized domains, then test popup and redirect on Chrome Android, Safari iOS, and an in-app browser. |

### Android app (com.sindulis.fitmeai)

| Check | Finding |
|---|---|
| Flow | Native Google sign-in through `@capacitor-firebase/authentication` (Credential Manager), `skipNativeAuth: true`; the ID token is passed to the JS SDK (`signInWithGoogle`). |
| Config | `android/app/google-services.json` has 3 Android OAuth clients (SHA-1 registered) and the web client (type 3) that Credential Manager needs. |
| Why it fails | Google answers `DEVELOPER_ERROR` (status 10) when the APK is signed with a key whose SHA-1 is not registered for `com.sindulis.fitmeai`. The release workflow registers the **upload key** SHA-1/SHA-256 on every release, so the APKs from fit-me1.web.app/download are covered. Builds signed with any other key fail: debug builds made on a PC (debug key not registered; its fingerprint is only on the owner's PC), and later **Google Play** installs (Play re-signs with the "app signing key", whose SHA-1 must be added from Play Console > App integrity). The app shows "Google sign-in is not set up for this app version" (`auth.errors.googleSetup`) for this case. |
| Permanent fix | (1) Add the Play app signing key SHA-1 and SHA-256 to the Firebase Android app once the app is on Google Play. (2) Register the debug key SHA-1 of every machine that builds test APKs, or test only with the signed APK. (3) Re-download `google-services.json` after adding fingerprints (the release workflow does this). (4) Test on a real phone with the exact APK users get. |

Status: Google sign-in = IMPLEMENTED (hidden). Root cause = DISCOVERED (configuration; the web part needs a console
change in Google Cloud, the Play part needs the Play Console). Not finalized in Phase 0, as the owner asked.

## 3. Existing users are not affected

- Email + password and phone users: "I already have an account" > email or phone, exactly as before.
- Users already signed in stay signed in (sessions are kept; nothing was reset).
- Users who signed up **only** with Google and are signed out: they cannot sign in again while the Google button is
  hidden. The deploy job counts users per sign-in method (counts only) so the owner can see how many this affects. If
  needed, an admin can switch `googleSignIn` on again at once (no new release needed); it then shows only after
  "I already have an account".
- No profile data was changed. New optional fields only: `contactEmail`, `emailVerified`, `targetsSource`.

## 4. Future account linking (keep guest data)

Goal: a guest can later "Save my profile" with Google or an email link and keep everything, because the **uid stays
the same**.

1. Email link (no password): `sendSignInLinkToEmail` with `handleCodeInApp: true`, then on return
   `linkWithCredential(currentUser, EmailAuthProvider.credentialWithLink(email, link))`. Needs "Email link
   (passwordless sign-in)" on in Firebase Auth, and on Android an App Link / Firebase Hosting link domain.
2. Google: web `linkWithPopup(currentUser, new GoogleAuthProvider())`; Android: native sign-in for an ID token, then
   `linkWithCredential(currentUser, GoogleAuthProvider.credential(idToken))`.
3. After linking, a Cloud Function (or the `onUserCreated`/`beforeUserSignedIn` blocking function) copies the now
   verified email into the trial registry, and sets `emailVerified: true` on the profile **server-side only**.
4. Error `auth/credential-already-in-use` (that Google account already has FitMe data): ask the user which data to keep.
   Option A: sign in to the existing account and leave the guest data (it is deleted later by the guest clean-up).
   Option B: a Cloud Function `mergeGuestInto(existingUid)` copies the guest's `users/{guestUid}/**` records into the
   existing account (deterministic ids, no overwrite), then deletes the guest. Never merge silently.
5. The existing `withLinking` helper in `src/data/auth.ts` already links a pending second credential after sign-in; it
   will be reused.

## 5. Guest data lifecycle and deletion policy

| Case | Policy | Built in |
|---|---|---|
| Guest deletes the profile (Settings > Delete account) | Same as any user: the `deleteAccount` function deletes `users/{uid}/**`, Storage files and the Auth user. | Exists (gaps listed in `FITME_MASTER_AUDIT.md` S-items, fixed in Phase 8) |
| Guest signs out after the warning | The data can no longer be opened. It is treated as inactive and removed by the clean-up below. | Phase 0 warning; clean-up Phase 8 |
| Inactive guest | A guest account with no sign-in for **180 days** is deleted with all its data by a scheduled job. A guest with a contact email gets a notice 14 days before. The privacy policy states this. | Phase 8 (scheduled job in `jobs.yml`, dry-run first, logs counts only) |
| Linked guest | Becomes a normal account; the inactive-guest rule no longer applies. | Section 4 |
| Firebase's own limit | Firebase can also auto-delete anonymous users after 30 days of inactivity if "automatic clean-up" is turned on (only available with Identity Platform). FitMe does not turn it on, so FitMe's own 180-day rule applies. | Decision |

## 6. Known risk to fix in Phase 1

Free stages and AI quotas are per account. A guest without a verified email or phone gets the 7-day Welcome Unlock
and the trial each time (same as unverified email accounts before Phase 0; `identityKey()` in
`functions/src/account/access.ts`). Someone could create many guests to get more free AI use. Phase 1 adds
per-device and per-IP rate limits on AI functions and App Check; the owner decides whether guests get the Welcome
Unlock (`FITME_PROGRESS.md`, open decisions).
