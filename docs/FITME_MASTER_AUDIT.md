# FitMe master audit

Audit date: 5 December 2026. Code: commit `14c8fcd` (production 2.1.0, default branch `ccr-e653337b-g4rwtg`).
Companion documents: `FITME_FEATURE_INVENTORY.md` (every feature with status and evidence), `FITME_ARCHITECTURE.md`
(how the system is built), `FITME_GAP_ANALYSIS.md` (owner roadmap vs today).

Note: this audit describes the code before Phase 0 (production 2.1.0). Phase 0 then added guest sign-in and hid the
Google button; see `FITME_FEATURE_INVENTORY.md` ("Phase 0 changes") and `FITME_PROGRESS.md`.

## 1. Executive summary (for the owner)

- FitMe 2.1.0 is a real, working app. Food, water, weight, sleep, workouts, planner, reminders, progress photos and
  reports save real data to Firebase. No fake numbers were found.
- The automatic checks pass. I ran them myself: 215 app tests, 88 server tests and 61 security-rule tests.
- Nothing has been tested on a real phone yet. All Android tests ran on emulators. So no feature can be called
  "device verified".
- Watches and health apps (Health Connect, Apple Health) have code, but no real watch or phone test. They are
  AWAITING HARDWARE VERIFICATION. Cloud watches (Garmin, Oura and others) are switched off because the needed server
  is not set up.
- There is NO shop. The Store tab only says "Coming soon" and lets people join a waiting list. There are no products,
  no orders, no cart and no shipping.
- Yoga, diabetes / blood sugar and medicines do not exist yet. Kannada and Malayalam do not exist yet.
- Payments on the website are built but cannot be tested until Cashfree test keys are saved. Mobile store payments
  (Google Play, Apple) and ads are not built.
- Sign-in before Phase 0: email, Google, phone and Apple, with the Google button always visible. Phase 0 (2.2.0)
  adds "Get started" (guest, no password) and hides the Google button.
- Main risks found:
  1. Messages from the website contact form and account-deletion requests are saved but no admin screen shows them.
     Customers may be ignored, and deletion requests are a legal duty.
  2. Deleting an account leaves some data behind (for example free-trial records, testimonials, support messages).
  3. App Check (a shield against fake apps and bots) is not switched on.
  4. A user can change their own country in the profile. Free Launch Mode and country prices use that country.
  5. Each server function can only handle about 2 requests at the same time. That is too low for many users.
  6. The iPhone app would crash when voice chat is used, because two permission texts are missing.
- Release housekeeping: the `main` branch is 42 commits behind the live code, there is no `v2.1.0` tag, and the web
  app shows a code number instead of "2.1.0".

## 2. How this audit was done

1. Read `CLAUDE.md` (both parts), `docs/AUDIT.md`, `AUDIT-LAUNCH.md`, `AUDIT-WEBSITE.md`, `PROGRESS-2.1.md`,
   `TEST-RESULTS-2.1.md`, and the PRD sections on tiers, modules and data.
2. Traced each feature from screen to data layer to Cloud Function to Firestore / Storage path and rule.
3. Ran on a clean export of `14c8fcd`: app `tsc --noEmit` (pass), app `vitest run` (215 tests; see inventory for the
   environment note), functions `tsc --noEmit` (pass), functions `vitest run` (88 / 88), Security Rules tests in the
   emulator (61 / 61). Did not run e2e, Android emulator or live checks; their evidence comes from
   `docs/TEST-RESULTS-2.1.md`.
4. Checked every package in both `package.json` files against imports.

## 3. Store / order module answer

**FitMe has no store, product, order, cart, payment-for-goods, shipping or inventory module.**
- `src/features/store/StoreScreen.tsx` shows "Coming soon" and a "Notify me" button that writes
  `storeWaitlist/{uid}` (rules-tested).
- `functions/src/billing/store.ts` is not a shop. It reads prices and writes subscription entitlements.
- The `product` field on `payments` is the subscription product (Premium / Pro).
- No code matches `shipping`, `inventory`, `cart`, `sku` or `addToCart`.
Store commerce and trainers are post-launch (PRD, CLAUDE.md Phase 6).

## 4. Findings by classification

Severity: **high** = fix before the next release or before scaling; **medium** = plan soon; **low** = clean-up.

### 4.1 Security risks

| ID | Finding | Severity | Evidence | Recommended fix |
|---|---|---|---|---|
| S1 | App Check is not enforced. Web has no reCAPTCHA Enterprise key in the production env, the native App Check plugin is never initialised (only `getToken` is called), and callables have `ENFORCE_APP_CHECK = false`. Anyone with the public config can call functions and public-create collections from scripts. | high | `functions/src/lib/callable.ts:8`; `src/lib/firebase.ts:30-53`; `.env.production.local` has no site key; `docs/DEPLOY.md:170` | Register providers in the console, call `FirebaseAppCheck.initialize` on native, set the web key, monitor metrics, then enforce for callables, Firestore and Storage |
| S2 | Plan decisions use the client-editable profile country. `userCountry()` reads `users/{uid}.country`; rules let the owner change it. With Free Launch Mode or a per-country tier override on, a user can pick that country to unlock Pro features. | medium | `functions/src/lib/policyStore.ts:21-24`; `functions/src/lib/policy.ts:41,59`; `firestore.rules` `match /users/{uid}` | Keep a server-written `billingCountry` (set at sign-up and on payment) and use it for gating and pricing |
| S3 | Free stages for every unverifiable account. `identityKey()` returns null without a verified email or phone, so each new email-password (unverified) account gets a new 7-day Welcome Unlock + 30-day trial with Pro AI quotas. Guest (anonymous) accounts would get the same. | medium | `functions/src/account/access.ts:60-90` | Decide the rule before guest launch (for example: AI features only after verification, or device limits) |
| S4 | Pro gating for planner and reports is UI-only. Rules let any owner write `users/{uid}/schedule`; reports are built on the client. Breaks golden rule 5 (gating on the server). Revenue risk only; no data exposure. | medium | `PlannerScreen.tsx:46`, `ReportsCard.tsx:27`, `src/domain/policy.ts:25,30`; rules `match /{collection}/{docId}` | Accept as product decision and document it, or gate planner writes with `hasPlan()` in rules |
| S5 | Public create-only collections (`contact_messages`, `deletion_requests`, `ios_waitlist`) accept writes from anyone; only a browser-side rate limit and shape checks protect them. | medium | `firestore.rules` public website section; `ContactPage.tsx:55-58` | App Check (S1) plus a server rate limit (route through a function) |
| S6 | `android:allowBackup="true"` lets Android back up app data, including the Firestore offline cache with health data. | low | `android/app/src/main/AndroidManifest.xml:6` | Set `allowBackup="false"` or add backup rules that exclude app databases |
| S7 | Sign-out does not clear the Firestore offline cache, so the last user's health data stays on a shared device. | low | `src/data/auth.ts` `signOut()` (no `clearIndexedDbPersistence`) | Terminate Firestore and clear persistence on sign-out |
| S8 | `app_config/{android,ios}` is written directly by admin clients, so release changes are not in the immutable `adminLogs`. | low | `firestore.rules` `match /app_config/{docId}`; `ReleasesPage.tsx:84,110` | Move the write into `adminAction` |
| S9 | `lookupBarcode` has no daily rate limit (other paid callables use `consume`). It calls Open Food Facts and can write `foods/off-*`. | low | `functions/src/foods/barcode.ts:28-33` | Add `consume(uid, 'barcode', limit)` |

No secret keys were found in client code or git. `android/app/google-services.json` is public client config.

### 4.2 Missing integrations

| ID | Finding | Severity | Evidence | Recommended fix |
|---|---|---|---|---|
| M1 | Website contact form writes `contact_messages`, but Admin > Support reads only `contactMessages` (the in-app form). Website messages are never shown to staff. | high | `src/features/website/pages/ContactPage.tsx:61`; `functions/src/admin/control.ts:450` | Show both in Support (or write both into one collection) |
| M2 | Public account-deletion requests (`deletion_requests`) are stored but nothing reads or processes them. Google Play requires deletion requests to be honoured. | high | `src/features/pages/DeleteAccountPage.tsx:26`; no reader in `src` or `functions/src` | Admin list with status, and a server action that finds the account by email and runs the delete |
| M3 | RevenueCat webhook exists, but there is no RevenueCat / Play Billing / StoreKit client. The Android app sends buyers to the website. | medium | `functions/src/billing/webhooks.ts:27`; no `@revenuecat` package | Build Phase 2 mobile billing before a Play Store release (see C1) |
| M4 | HRV, SpO2 and sleep stages are saved from Health Connect / HealthKit but no screen shows them. | medium | `src/data/healthSync.ts:143-171,185`; only `HeartRateCard.tsx` reads `healthDaily` | Health dashboard cards (Phase 5) |
| M5 | Open Wearables bridge has no server to talk to; flag off. | medium | `functions/src/wearables/openWearables.ts:13-16` | Deploy or remove from the UI until ready |
| M6 | Ads (AdMob) not built. | low | No package or code | Phase 2 decision |

### 4.3 Data consistency issues

| ID | Finding | Severity | Evidence | Recommended fix |
|---|---|---|---|---|
| D1 | Delete account leaves data: `access/{uid}`, `grants/{uid}`, `userStatus/{uid}`, `wearableLinks/{uid}` (and the remote Open Wearables user), the user's `testimonials` + `testimonials/{uid}/` Storage files + public copies, `contactMessages`, `diagnostics`, `aiUsage`, `couponRedemptions`. (Payments may be kept for tax law; `trialRegistry` is kept on purpose.) | high | `functions/src/account/deleteAccount.ts:11-27` | Extend the function and its integration test; write a retention list in the privacy page |
| D2 | Export misses the same server-side records (access, grants, testimonials, contact messages, payments). | medium | `functions/src/account/exportData.ts:15-60` | Add them |
| D3 | `createRecord` and `updateRecord` call `setDoc` / `updateDoc` with `void`. A rejected write (rules, quota) is lost silently after the "saved" toast. | medium | `src/data/records.ts` (`void setDoc`, `void updateDoc`) | Catch rejections from the pending write and show a "not saved" notice / diagnostics |
| D4 | `upsertRecord` treats "offline and not cached" as new and does a full `setDoc` with a new `createdAt`. If the document exists on the server, the write is rejected by `immutableOnUpdate` when it syncs. | low | `src/data/records.ts:63-85` | Use `setDoc(..., { merge: true })` without `createdAt` for device upserts, or retry online |
| D5 | Version numbers disagree: `package.json` 0.0.0, Android 2.1.0 (203), iOS 1.0 (1), web Settings shows the git short SHA from `VITE_APP_VERSION`. | low | `package.json`; `android/app/build.gradle:21-22`; `ios/App/App.xcodeproj/project.pbxproj`; `deploy/write-web-env.mjs:13`; `SettingsScreen.tsx:278` | One version source for all three |

### 4.4 Performance issues

| ID | Finding | Severity | Evidence | Recommended fix |
|---|---|---|---|---|
| P1 | Every callable has `maxInstances: 2` and `cpu: 'gcf_gen1'` (one request per instance). At most about 2 parallel requests per function (3 for `searchFoods`). Many users at once will queue or fail. | high (before scaling) | `functions/src/lib/callable.ts:15-26` | Request regional CPU quota; raise per function (search, coach, member actions first); load test |
| P2 | `adminOverview` lists up to 20,000 Auth users and reads all verified payments each time it opens. | medium | `functions/src/admin/admin.ts:22-60` | Pre-computed counters updated by jobs |
| P3 | Long food history renders every row (render-on-scroll was tried and reverted). | low | `docs/AUDIT-LAUNCH.md` Performance row | Virtualise later with a test |
| P4 | 117 MB of screenshots and videos in git. | low | `docs/screenshots`, `docs/videos` (418 files) | Move to Storage or Git LFS |

### 4.5 Partial features (work but incomplete)

| ID | Finding | Severity | Evidence |
|---|---|---|---|
| F1 | Google sign-in cannot be hidden: no flag at HEAD (owner wants it hidden). Guest sign-in not committed. FIXED in Phase 0 (2.2.0). | high (owner priority) | `SignInScreen.tsx:97-106`; no `signInAnonymously` in HEAD |
| F2 | Apple and phone sign-in BLOCKED on console / Apple setup. | medium | `TEST-RESULTS-2.1.md` A4 |
| F3 | Cashfree checkout BLOCKED on sandbox keys. | medium | `TEST-RESULTS-2.1.md` Q6-Q12 |
| F4 | AI features (coach, photo scan, generators) have unit tests but no recorded live Gemini run with a paid user. | medium | `functions/test/*.test.ts`; `TEST-RESULTS-2.1.md` I1 |
| F5 | Exercise library: 102 entries, no media, few Indian exercises; yoga only 8 poses. | medium | `functions/src/exercises/library.ts` |
| F6 | Languages: hi/te/ta/ar about 76-78% of keys, de/es/fr/id/pt about 67%; admin and website English only; no kn/ml. | medium | `src/locales/*.json` key counts |
| F7 | Value labels are manual / ai / device / import, not the Measured / Device-derived / Estimated / Manual entry labels the master rules ask for. | medium | `firestore.rules` `validRecord`; `BodyPanels.tsx:336,530` |
| F8 | No saved custom workout routines. | low | `docs/PROGRESS-2.1.md` row B |

### 4.6 Missing features (owner roadmap)

Yoga module, glucose / diabetes tracking with urgent-care guidance, medication list and reminders, Kannada and
Malayalam, nutritionist / coach / operations admin roles, Play Billing / StoreKit, ads, real-device test program,
`docs/FITME_PROGRESS.md`, `docs/FITME_AUTH_MIGRATION.md`. Details and sizes: `FITME_GAP_ANALYSIS.md`.

### 4.7 Duplicates

| ID | Finding | Severity | Evidence | Recommended fix |
|---|---|---|---|---|
| U1 | Two contact collections for the same job: `contact_messages` (website) and `contactMessages` (app). | medium | see M1 | Merge |
| U2 | Two admin back-end styles: 15 single-purpose callables in `admin/admin.ts` and the `adminAction` router in `admin/control.ts`. | low | `functions/src/index.ts` | Move the old ones into the router over time |
| U3 | Shared logic copied between client and functions (`policy`, `billing`, `adminRoles`, `appConfig`, `accessSchema`). Kept in sync by mirror tests. | low | `src/domain/__tests__/*-mirror.test.ts` | Acceptable; consider a shared package |
| U4 | Legacy role `moderator` = `support`. | low | `functions/src/lib/adminRoles.ts:31-39` | Migrate claims, then remove |

### 4.8 Dead code and unused rule surface

| ID | Finding | Severity | Evidence |
|---|---|---|---|
| X1 | `startTrial` callable has no client caller (only integration tests). | low | `functions/src/billing/subscription.ts:29` |
| X2 | `trialReminders` is normally not deployed (`SCHEDULED_FUNCTIONS=off`); `jobs.yml` does the work. | low | `functions/src/index.ts`; `.github/workflows/jobs.yml` |
| X3 | Rules allow `users/{uid}/plans`, `habits`, `reports`, and client writes to `planInterest`, but no client code writes them. | low | `firestore.rules`; `src/data/records.ts` `RecordCollection` |
| X4 | `ios_waitlist` is from the old download page (still read in Admin > Releases). | low | `ReleasesPage.tsx:66` |

### 4.9 Unused dependencies

Checked every package name against imports in `src`, `scripts`, `e2e`, `tests`, configs and workflows.

| Package | File | Finding |
|---|---|---|
| `i18next-browser-languagedetector` | `package.json` dependencies | Not imported (`src/lib/i18n.ts` uses its own `detectDeviceLocale`) - remove |
| `workbox-window` | devDependencies | Not imported - remove |
| `autoprefixer` | devDependencies | Not used (Tailwind 4 via `@tailwindcss/vite`) - remove |
| `@vitest/coverage-v8` | devDependencies | No script uses coverage - use it or remove |
| `esbuild` | devDependencies | Not imported directly (Vite / tsx bring their own) - likely removable, check `tsx` scripts first |
| `@capacitor-community/background-geolocation` | dependencies | Used (loaded with `registerPlugin('BackgroundGeolocation')` in `RouteTracker.tsx`) - keep |
| Functions (`@google/genai`, `firebase-admin`, `firebase-functions`, `zod`) | `functions/package.json` | All used |

`prettier`, `firebase-tools`, `@capacitor/android`, `@capacitor/ios`, `@types/*` are tools or types and are fine.

### 4.10 UI inconsistencies

| ID | Finding | Severity | Evidence |
|---|---|---|---|
| I1 | Web app version shows a git SHA, not "2.1.0" (master rules step 6 cannot be met). | low | `SettingsScreen.tsx:278`, `deploy/write-web-env.mjs:13` |
| I2 | Server-sent texts (stage reminders, support reply titles) are English only. | low | `functions/src/scripts/run-jobs.ts` `TEXT`; `control.ts` support reply `{ en: ... }` |
| I3 | Missing translations fall back to English mid-screen for non-English users. | medium | key counts (F6) |

### 4.11 Platform and compliance notes

| ID | Finding | Severity | Evidence | Recommended fix |
|---|---|---|---|---|
| C1 | If FitMe goes on Google Play: APK self-updater (`REQUEST_INSTALL_PACKAGES`) and sending users to the website to buy digital plans both conflict with Play policies; Play also needs an AAB, not an APK. Fine for today's direct APK download. | medium | `AndroidManifest.xml`; `android-release.yml:120` (`assembleRelease`); `PlansScreen.tsx` | Separate Play flavour: AAB, no self-update, Play Billing (or approved alternative billing) |
| C2 | iOS `Info.plist` lacks `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription`. iOS stops the app when voice input starts. | medium (iOS not shipped) | `ios/App/App/Info.plist` (0 matches); `src/features/coach/voice.ts:35-64` | Add both texts before any iOS build |
| C3 | iOS project version 1.0 (1); `aps-environment` development. | low | `project.pbxproj`, `App.entitlements` | Set at iOS release |
| C4 | Git process differs from the master rules: production code is on `ccr-e653337b-g4rwtg` (default branch, auto-deploys to fit-me1), `main` is 42 commits behind, only tag `v2.0.0`. | medium | `git rev-list --count origin/main..HEAD` = 42; `deploy.yml:17-22` | Fast-forward `main` to the default branch (owner approval), tag `v2.1.0`, then follow the branch-PR-merge rule |
| C5 | Workflows call fit-me1 "dev" although it is production. Staging / production projects do not exist. | low | `deploy.yml:38-40` | Rename or create a real staging project |

## 5. Quick fixes (verified real issues; small effort)

No crash, broken navigation or failing save was found in the shipped Android or web flows: the unit, rules and
integration suites pass, and the 2.1 e2e and emulator runs in `TEST-RESULTS-2.1.md` are green. These are the small,
real fixes found:

| # | Fix | Why | Where |
|---|---|---|---|
| 1 | Show website contact messages in Admin > Support | Customer messages are invisible today (M1) | `functions/src/admin/control.ts` support actions, `src/features/admin/SupportPage.tsx` |
| 2 | Show and process `deletion_requests` in Admin | Legal / Play duty (M2) | new admin action + list |
| 3 | Delete the leftover records on account deletion | Privacy (D1) | `functions/src/account/deleteAccount.ts` + `tests/integration/callables.test.ts` |
| 4 | Add iOS microphone and speech permission texts | iOS crash on voice (C2) | `ios/App/App/Info.plist` |
| 5 | Add a daily limit to `lookupBarcode` | Abuse / cost (S9) | `functions/src/foods/barcode.ts` |
| 6 | Show "2.1.0" (plus build) in Settings | Release check (I1, D5) | `deploy/write-web-env.mjs`, `SettingsScreen.tsx` |
| 7 | Remove unused packages | Smaller installs (4.9) | `package.json` |
| 8 | `allowBackup="false"` | Health data in backups (S6) | `AndroidManifest.xml` |

## 6. What needs a real device or hardware

On-device step counter, Health Connect sync (Samsung Health, Wear OS, Fitbit via Health Connect), Apple Health,
heart rate / HRV / SpO2 / sleep stages, GPS outdoor route, live notification on a real phone, reminders after a real
reboot, voice chat microphone, camera photo scan and barcode on a phone, APK in-app update from 2.0.2, Google sign-in
on a phone. All are AWAITING HARDWARE VERIFICATION. Cloud wearables additionally need the Open Wearables server and
vendor accounts.

## 7. Things I could not confirm

- Whether production Firestore has the exercise library and full food index seeded (no console or database access
  used in this audit).
- Whether App Check enforcement is set for Firestore / Storage in the Firebase console (console setting, not in code).
- Live Gemini answers, Cashfree payments and FCM delivery (need keys, accounts or devices).
- Google Play policy outcomes (C1) depend on how the owner distributes the app; the notes above are a risk check, not
  legal advice.
