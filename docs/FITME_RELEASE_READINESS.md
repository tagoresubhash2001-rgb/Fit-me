# FitMe release readiness

## QA & Free-Launch Pass, 29 December 2026 (branch `feat/master-2.14-qa`)

**STATUS: NO-GO FOR PRODUCTION DEPLOYMENT OR APK PUBLISHING.**
**Nothing was deployed to Firebase Hosting, Cloud Functions, Firestore Rules, or APK distribution. Prior local work on the older `2.12.4` worktree (`36` files) is preserved separately on branch `wip/local-dec29` (`b8bd8a7`).**

### Gate Status

| Gate | Status | Notes |
|---|---|---|
| Branch / baseline hygiene | PASS | Built on `feat/master-2.14-qa` from `origin/ccr-e653337b-g4rwtg` (`6c3def7`, `2.14.0`) |
| Free-at-launch & no Cashfree checkout | PASS | Cold-start `policyLoaded` gate avoids paywall flashes; `PricingPage` and `prerender-site.mjs` remove Cashfree checkout triggers |
| Home Dual Calorie Ring (burned outer / consumed inner) | PASS | Green outer burned ring + semantic red inner consumed ring + tap ring -> `/food` (`CalorieRing.test.tsx`) |
| Dedicated Water (`/water`) & Health Overview | PASS | `/water` screen with `100/150/200/250/300/500 ml` presets & double-tap guard; Health defaults to `Overview` (`WaterAndHealth.test.tsx`) |
| Persistent Notification Center | PASS | Unread count pill, preserved unread state until read, Mark All / Mark Single, date grouping, reading never deletes (`InboxButton.test.tsx`) |
| Regional Food Search (EN / TE / TA) | PASS | 15/15 target dish & transliteration queries verified via `FoodIndex` |
| App unit & component suite (`npm test`) | PASS | `77` files / `488` tests passed (`npm run lint` clean, `npm run build` clean) |
| Server build & tests (`functions`) | PASS | `19` files / `219` tests passed (`lint` & `tsc` clean) |
| Headless Chrome browser QA (`dist/`) | PASS | `390x844` mobile & `1280x800` desktop (`EN/TE/TA/HI/KN/ML`, `/pricing`, `/water` redirect) |
| Android Capacitor 8 APK build | BLOCKED | Only OpenJDK `17.0.21` installed on Windows host; Capacitor 8 Gradle / Firebase emulators require JDK 21 |
| Installed APK Google / Phone OTP / device sensors verification | BLOCKED | Requires JDK 21 APK artifact + physical Android device + test OTP / interactive OAuth session |

---

## Product review, 23 December 2026 (branch `feature/product-review`)

**Not released. Nothing was pushed, deployed or published, and no production record or setting was read or changed.** Live version stays 2.13.0.

| Question | Answer |
|---|---|
| Code status | INTEGRATION VERIFIED on the Firebase emulators, in Chrome and on an Android 16 emulator |
| RELEASE READY? | No. Missing: checks in the other browser engines (they run on a pull request), a real phone, native review of the translations |
| Safe to put on a preview link? | Yes. A pull request publishes a temporary website preview and runs the full CI |

### What a release would change for users

Language screen before sign-in; notification list behind the bell; FitMe Points; second ring on the calorie card; calorie card first on phones; profile completeness and Your data in Settings; many more texts in Telugu, Tamil, Hindi, Kannada and Malayalam; Malayalam food search; Android Back button behaviour.

### Order for a release, after the owner approves

1. Push the branch and open a pull request (CI runs; a preview link is published).
2. Look at the preview. Sign-in on the preview uses the live accounts and the live database, so use a test account.
3. Raise the version number (this branch keeps 2.13.0). Raising it in `android/app/build.gradle` on the default branch also builds, tests and publishes the Android app and notifies every user.
4. Merge. The merge deploys Security Rules and Cloud Functions with the website. The Points tile and the reminder history need the new rules, so rules must not be skipped.
5. Check live: language screen on a fresh browser, bell, Points tile, no console errors, function log for `memberAction`.
6. Separately, still open from 2.13.0: the food seed on production (backup and trial run first).

### Way back

Redeploy commit `df8f041`. The new collection and fields are optional and ignored by the older app. Points already awarded stay in the database and do no harm.

### Risks to know before releasing

| Risk | Why | Mitigation |
|---|---|---|
| Every existing user on a new device or after clearing data sees the language screen once | By design | One tap |
| Existing installs are not asked again | The flag is per device; people who already use the app keep their language | - |
| Translations are unreviewed | Written by the assistant | Native review, medical texts first |
| Points cost server calls | One call after diary entries and on app open | Delayed, merged, 60 a day per user |
| "Free plan" and "Upgrade" still show | Owner decision pending | Decide before release |

### Blocked or not done

Real phone and watch, iPhone, microphone speech, photo AI, slow-network simulation, other browser engines on this Mac, reminder history on a device, live Analytics events.

---

## Master repair, 21 December 2026 (branch `feature/master-audit-repair`)

**Not released. Nothing was pushed, deployed, published or changed in production.** Code status: INTEGRATION VERIFIED on emulators. Not RELEASE READY, because
real devices, iPhone, real speech and the real photo AI are not tested. Results: `FITME_TEST_RESULTS.md`.

Order for a release, after the owner approves. Pushing the work branch alone does not deploy.

1. Push the branch and open a pull request. CI (three browser engines, Android build) runs only on the pull request.
2. Raise the version number. This branch keeps 2.12.11.
3. Deploy **rules and functions before the website**, so favourites and the new search exist when the new screens arrive.
4. Run the food seed on production (backup of `foods` first). This also repairs the carbohydrate values. The deploy does not do this step.
5. Android: update the Health apps declaration in Play Console for blood pressure and height, then release.
6. Test with one real Android phone and watch using `FITME_DEVICE_TEST_REPORT.md`.

Way back: deploy the earlier commit `19999a1`. New fields are optional, so the older app can still read the data. Seeded foods stay; they do no harm.

Before a wide launch: nutritionist review of the recipes, a native reader for Telugu, Tamil and Hindi, terms of use for IFCT 2017 data, Firebase package update.

The text below is from 2.12.0. Its notes on switched-off billing were not checked again; later releases did run the deploy jobs.

---

Updated 6 December 2026 (version 2.12.0, Phase 10). Status labels follow `CLAUDE.md`. This page says what can ship today, what
is blocked, and what still needs a real phone or watch. Details and evidence are in `FITME_PROGRESS.md`.

## Overall

**Web app (https://fit-me1.web.app): live and working for the parts that do not need Cloud Functions.**

**Not RELEASE READY as a full product**, because the billing account on fit-me1 is delinquent. The features that
need the server (food photo scan, barcode lookup on the server, AI coach, payments, admin tools, push reminders and
the signed Android release) cannot run until billing is fixed. See `FITME_FIREBASE_STATUS.md`.

## By area

| Area | Web | Android | iPhone | Notes |
|---|---|---|---|---|
| Guest sign-in, onboarding, targets | QC PASSED (live) | BUILD VERIFIED (earlier release) | NOT STARTED (no iOS build in CI) | Google Sign-In hidden, code kept |
| Food diary, water, weight, sleep | QC PASSED (live) | BUILD VERIFIED | NOT STARTED | |
| Workouts timer, exercise library, yoga | QC PASSED (live) | BUILD VERIFIED | NOT STARTED | |
| GPS walks (20 and 30 min, pause, reopen) | INTEGRATION VERIFIED (3 browser engines) | AWAITING HARDWARE VERIFICATION (screen locked) | NOT STARTED | Bug fixed in 2.11.0: time no longer lost when the app closes |
| Steps, Health Connect, watches | Web steps screen QC PASSED (live) | AWAITING HARDWARE VERIFICATION | AWAITING HARDWARE VERIFICATION | Never shows invented values |
| Blood sugar, medicines, reminders | QC PASSED (live) | AWAITING HARDWARE VERIFICATION (reminders after a reboot) | NOT STARTED | No dosing advice; urgent-care guidance for dangerous readings |
| Meal plans, fitness plans, planner | QC PASSED (live) | BUILD VERIFIED | NOT STARTED | Nutritionist review NOT STARTED |
| Export (JSON, CSV) and delete account | QC PASSED (live 2.10.1) | BUILD VERIFIED | NOT STARTED | Works without functions; fast since 2.10.1 (see below). Server delete now also removes support messages, stories, diagnostics and AI usage (2.12.0) |
| Languages (12) | QC PASSED for layout (300 views) | | | Translations other than English need native review |
| Food photo scan, server barcode lookup | BLOCKED (billing) | BLOCKED (billing) | | Code ready and unit tested |
| AI coach (Jai and Jaya) | BLOCKED (billing) | BLOCKED (billing) | | |
| Payments (Cashfree, Play, App Store) | BLOCKED (billing, and paid plans not on sale) | BLOCKED | | |
| Admin panel and roles (8 roles, care team with consent) | INTEGRATION VERIFIED (emulator, 3 engines); live actions BLOCKED (billing) | | | `FITME_ADMIN_RBAC.md` |
| Push notifications from the server | BLOCKED (billing) | BLOCKED | | Local reminders work |
| Signed Android release (APK / AAB) | | BLOCKED (signing key is in Secret Manager, which needs billing) | | Unsigned debug build is checked in CI from 2.10.1 |

## Live check of 2.10.0 (6 Dec 2026, a new guest on a 390 px phone screen)

| Check | Result |
|---|---|
| Welcome screen, no Google button | PASS |
| Onboarding as a guest | PASS |
| Version shown in Settings | PASS: "Version 2.10.0 (b58f98a)" |
| Workouts timer | PASS |
| Yoga library | PASS |
| Steps screen | PASS |
| Blood sugar reading saved | PASS |
| Medicines screen and disclaimer | PASS |
| Meal plan created and saved | PASS |
| Fitness plan created | PASS |
| Food diary | PASS |
| Language switch to Kannada and back | PASS |
| Download my data (JSON) | **Too slow**: worked, but took about 100 seconds |
| Delete account | **Too slow**: did not finish within 60 seconds |
| Console errors | Only the blocked Cloud Functions (getAccess, exportData, deleteAccount). No other errors, no failed images or files. |

**Cause of the slow export and delete:** with functions off, the app reads 30 kinds of records one after another,
and each read waits for the network. **Fix in 2.10.1:** the reads run at the same time and the deletes go in batches.
The emulator test passes. **Live check of 2.10.1 (6 Dec 2026, new guest, phone size): 14 of 14 PASS**, including JSON +
CSV export (60 CSV rows) and deleting the guest account. The only console errors are the Cloud Functions calls that
fail while billing is off (getAccess, exportData, deleteAccount); the app falls back correctly.

## Live check of 2.12.0 (6 Dec 2026, new guest, phone size)

**15 of 15 PASS**: welcome without a Google button, guest onboarding, "Version 2.12.0 (d55040a)" in Settings, timer,
yoga, steps, blood sugar, medicines, meal plan, fitness plan, food diary, JSON + CSV export, Care team card,
Kannada and back, delete account. Console errors: only the Cloud Functions calls blocked by billing. No failed
images or files.

## Before a public launch

1. Fix billing on fit-me1 (owner). Then deploy functions, set the secrets, test scan, barcode, AI, export, delete.
2. Turn on App Check (Play Integrity, App Attest, reCAPTCHA Enterprise) and test it on real devices.
3. Test on real Android phones and an iPhone: steps, Health Connect / HealthKit, watches, reminders after a reboot.
4. Native-speaker review of every translation, especially medical words.
5. Nutritionist review of the food database and meal plans; clinician review of the diabetes and medicine screens.
6. Owner: phone checklist in `FITME_DEVICE_TEST_REPORT.md`.

Phase 10 reports: `FITME_QA_TEST_PLAN.md`, `FITME_QC_REPORT.md`, `FITME_PERFORMANCE_REPORT.md`,
`FITME_SECURITY_AUDIT.md` section 6.

## Google Play checklist

| Item | Status | Notes |
|---|---|---|
| App id `com.sindulis.fitmeai`, version 2.12.0 (code 2120) | IMPLEMENTED | `android/app/build.gradle` |
| Target SDK 36, min SDK 26 | IMPLEMENTED | `android/variables.gradle` (Play requires the latest target level each August) |
| Signed release (AAB) with the upload key | BLOCKED (key is in Secret Manager; billing) | Workflow `android-release.yml` ready |
| Google sign-in back on, with account linking so guest data is kept | NOT STARTED on purpose (hidden now) | Steps in `FITME_AUTH_MIGRATION.md` sections 2 and 4: fix the SHA-1 / OAuth client, then `linkWithCredential` |
| Email verification before an email counts as an account | NOT STARTED | Today an email is only a contact address (`emailVerified: false`) |
| Privacy policy URL | IMPLEMENTED | https://fit-me1.web.app/privacy |
| Account deletion URL (Play requirement) | IMPLEMENTED | https://fit-me1.web.app/delete-account; in-app delete works without functions |
| Health Connect declaration (each READ permission with its reason) | IMPLEMENTED in the app (rationale screen opens the privacy policy); Play Console form NOT STARTED | 24 read permissions in the manifest; only declare the ones the app shows |
| Health apps declaration and medical disclaimer | IMPLEMENTED in the app | No diagnosis, no dosing |
| Data safety form | NOT STARTED (owner fills it in Play Console) | Data list: `docs/store/google-play.md` |
| Location in the background (GPS walk with the screen off) | IMPLEMENTED as a foreground service with a notification | Play asks for a short video of the feature |
| Exact alarms for medicine reminders | IMPLEMENTED (only when the user allows) | |
| Store listing text and screenshots | IMPLEMENTED (draft) | `docs/store/google-play.md`, `public/screenshots/phone-*.png` |
| Content rating, target audience (18+ for health data), ads declaration | NOT STARTED (Play Console) | |
| Paid plans through Google Play Billing | NOT STARTED (paid plans not on sale) | RevenueCat code ready |

## App Store checklist

| Item | Status | Notes |
|---|---|---|
| iOS project and build | BLOCKED | Needs a Mac with Xcode and an Apple Developer account. Steps: `docs/store/ios-mac-steps.md` |
| HealthKit entitlement and usage texts (read steps, heart rate, sleep, glucose...) | NOT STARTED (needs the iOS project) | Code path exists through the Capacitor health plugin |
| Sign in with Apple (required if Google sign-in is offered) | NOT STARTED | Needed when Google sign-in is switched back on |
| Account deletion in the app (rule 5.1.1(v)) | IMPLEMENTED | Same delete as Android and web |
| Privacy nutrition labels | NOT STARTED (App Store Connect) | Use the same data list as the Play data safety form |
| Background location and notifications usage texts | NOT STARTED | |
| In-app purchases for plans | NOT STARTED (paid plans not on sale) | |
