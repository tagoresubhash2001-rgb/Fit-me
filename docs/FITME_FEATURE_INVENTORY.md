# FitMe feature inventory

## Master repair, 21 December 2026 (branch `feature/master-audit-repair`, not released)

| Feature | Status in 2.12.11 | Status on this branch |
|---|---|---|
| Food search in English, Telugu, Tamil, Hindi | IMPLEMENTED, many wrong answers | INTEGRATION VERIFIED |
| Food values (USDA survey foods) | 4,944 without carbs | INTEGRATION VERIFIED (needs the seed) |
| Amounts and units | Rounded typed values | INTEGRATION VERIFIED |
| Recent, frequent, favourites, past meals, copy | NOT STARTED | INTEGRATION VERIFIED |
| Own meal names, editing saved meals | NOT STARTED | INTEGRATION VERIFIED |
| Voice food logging | NOT STARTED | INTEGRATION VERIFIED with typed words; microphone AWAITING HARDWARE VERIFICATION |
| Photo review with choices | One guess | INTEGRATION VERIFIED for failure; real AI BLOCKED |
| Health Connect sync | IMPLEMENTED, several types missing | INTEGRATION VERIFIED on an emulator |
| Apple Health, iPhone steps | IMPLEMENTED | IMPLEMENTED; BLOCKED for testing |
| Heart tab, workout heart rate, blood pressure | Cards inside Steps | INTEGRATION VERIFIED |
| Watch directory with proof of received data | List only | INTEGRATION VERIFIED on an emulator |
| Everything else | See below | Not changed; run-throughs pass |

---

Audit date: 5 December 2026. Code audited: commit `14c8fcd` (HEAD of `feature/phase-0-audit-guest-auth`, identical to
`origin/ccr-e653337b-g4rwtg`, the repository's default branch and the source of production 2.1.0).
This is the baseline before Phase 0. The Phase 0 sign-in changes (guest entry, Google hidden, new onboarding) are
recorded in the "Phase 0 changes" table right below, and rows A2 and A5 are updated for them.

Method: each feature was traced UI (`src/features`) -> data layer (`src/data`, `src/domain`) -> Cloud Function
(`functions/src`) -> Firestore / Storage path and its rule -> tests. Existing reports (`docs/AUDIT*.md`,
`docs/TEST-RESULTS-2.1.md`) were used as leads and re-checked against code.

Checks run during this audit (on a clean export of `14c8fcd`):

| Check | Result |
|---|---|
| App unit tests (`vitest run`) | 215 tests. 203 passed in the export; the other 3 files could not load there only because `node_modules` was a symlink (Vite "Denied ID" for flag SVGs). In the real checkout 214 pass and 1 fails only because of the uncommitted guest-auth edits (missing new i18n keys). |
| App typecheck (`tsc --noEmit`) | Pass |
| Functions tests (`functions`, `vitest run`) | 88 of 88 pass |
| Functions typecheck | Pass |
| Security Rules tests (Firestore + Storage emulator) | 61 of 61 pass |
| e2e, Android emulator, live site | Not re-run here. Evidence taken from `docs/TEST-RESULTS-2.1.md` (CI runs and release run 46276298684). |

Status labels used: NOT STARTED, DISCOVERED, IN PROGRESS, IMPLEMENTED, BUILD VERIFIED, INTEGRATION VERIFIED,
DEVICE VERIFIED, QA PASSED, QC PASSED, RELEASE READY, BLOCKED.
Rule used: code + unit tests = BUILD VERIFIED at most; + emulator / e2e run = INTEGRATION VERIFIED at most; an Android
emulator is not a real device, so nothing here is DEVICE VERIFIED. Nothing is QA PASSED / QC PASSED / RELEASE READY
because no independent QA/QC sign-off record exists.

## Phase 0 changes (branch `feature/phase-0-audit-guest-auth`, version 2.2.0)

| ID | Feature | Status | Evidence |
|---|---|---|---|
| P0-1 | Guest entry with Firebase Anonymous Auth ("Get started") | INTEGRATION VERIFIED (emulator) | `src/data/auth.ts` `signInAsGuest`; `e2e/guest-auth.cjs` 6 of 6 on the Emulator Suite; live check after deploy in `docs/FITME_PROGRESS.md` |
| P0-2 | Guest session survives reload / restart | INTEGRATION VERIFIED (web emulator); Android emulator check in `e2e/android/smoke.sh` | IndexedDB persistence (`src/lib/firebase.ts`); e2e step "guest session survives a reload" |
| P0-3 | Google button hidden (admin switch `appConfig/features.googleSignIn`, off by default; or `VITE_AUTH_GOOGLE_ENABLED=true`) | INTEGRATION VERIFIED | `SignInScreen.tsx`, `SignInScreen.test.tsx` (3 tests), e2e step 1 |
| P0-4 | Onboarding: welcome, optional email (`contactEmail`, `emailVerified: false`), consent (required, saved to `users/{uid}/settings/consents`), every profile step skippable with general targets | INTEGRATION VERIFIED | `Onboarding.tsx`, `generalTargets()` + unit test, e2e step 2 |
| P0-5 | Guest sign-out warning (data cannot be reopened) | INTEGRATION VERIFIED | `src/features/auth/GuestSignOut.tsx`, e2e last step |
| P0-6 | Rules: guest A cannot read or write guest B; contact email never verified by the client | INTEGRATION VERIFIED | `tests/rules/firestore.rules.test.ts` "guest (anonymous) accounts" (4 tests; 65 of 65 rules tests pass) |
| P0-7 | Anonymous sign-in switched on in fit-me1 | see `docs/FITME_PROGRESS.md` | Deploy job "Auth settings (guest sign-in)" runs `functions/src/scripts/auth-setup.ts` |

## Current status after Phases 1-10 (6 December 2026, version 2.12.0)

The table in section 2 is the Phase 0 baseline. These rows replace it where the status has changed. Evidence for
each row is in `FITME_PROGRESS.md` (phase details) and `FITME_QC_REPORT.md`.

| ID | Feature | Status now |
|---|---|---|
| A5 | Guest entry, Google hidden | QC PASSED (web live 2.10.1); Android AWAITING HARDWARE VERIFICATION |
| E3 | Health Connect / HealthKit sync | Health Connect: AWAITING HARDWARE VERIFICATION. HealthKit: BLOCKED (no iOS build) |
| E-new | Steps screen with sources, hourly steps, honest "not available" for device metrics | QC PASSED (web live) |
| F1 | Workout timer (intervals, pause, reload, finish, saved as Estimated) | QC PASSED (web live); 3 browser engines in CI |
| F2 | GPS walks, runs, rides | INTEGRATION VERIFIED (20 and 30 min, pause, reopen; bug fixed in 2.11.0); phone with locked screen AWAITING HARDWARE VERIFICATION |
| F5 | Exercise library (regional names, filters, personal bests) | QC PASSED (web live); staff editor BLOCKED (billing) |
| F6 | Yoga (suggestions, safety check, guided player, history) | QC PASSED (web live) |
| G-new | Blood sugar (manual, own target, urgent-care guidance, mmol/L, CSV/PDF) | QC PASSED (web live); CGM direct BLOCKED; Health Connect glucose AWAITING HARDWARE VERIFICATION |
| G-new | Medicines (exactly as prescribed, doses taken, adherence, PDF, reminders) | INTEGRATION VERIFIED; reminder ringing on a phone AWAITING HARDWARE VERIFICATION |
| H-new | Meal plans and fitness plans | QC PASSED (web live); nutritionist review NOT STARTED |
| C-scan | Food photo scan, AI analysis | Honest failure INTEGRATION VERIFIED (`qc-scan.cjs`); real AI BLOCKED (billing) |
| K2 | Admin roles | INTEGRATION VERIFIED, now 8 roles including nutritionist and fitness coach (Phase 9) |
| K3 | Website contact messages for staff | IMPLEMENTED (Admin > Support lists them); live BLOCKED (billing) |
| K4 | Website account-deletion requests | IMPLEMENTED (Admin > Support lists them, status changes logged); live BLOCKED (billing) |
| K5 | Care team: assignment, user consent, least-privilege view, access log, notes | INTEGRATION VERIFIED (emulator, 3 engines); live BLOCKED (billing) |
| N1 | Languages: 12 including Kannada and Malayalam | QC PASSED for layout (300 views); native review NOT STARTED |
| O2 | Data export (in-app JSON and CSV without functions; server export adds care data) | QC PASSED (web live 2.10.1) |
| O3 | Delete account (in-app without functions; server delete covers every per-user record since 2.12.0) | In-app QC PASSED (web live 2.10.1); server delete IMPLEMENTED, live BLOCKED (billing) |
| I-all | Payments, AI coach, push from the server | BLOCKED (billing; paid plans not on sale) |

## 1. Store / order module: the clear answer

**FitMe has NO real store, NO physical products, NO orders, NO cart, NO shipping and NO inventory.**

| What exists | Evidence |
|---|---|
| A "Coming soon" Store tab with a "Notify me" button | `src/features/store/StoreScreen.tsx` (only an EmptyState card and a button) |
| The button writes one document per user to `storeWaitlist/{uid}` (uid, createdAt, country, language) | `StoreScreen.tsx:29-33`; rule `firestore.rules` `match /storeWaitlist/{uid}`; rules test "owner can join once with allowed fields only" |
| Admin can switch the Store tab off (`appConfig/features.store`) | `src/domain/appConfig.ts` `FEATURE_KEYS` |
| `functions/src/billing/store.ts` | NOT a shop. It is the subscription "data store": loads `appConfig/pricing`, reads/writes `entitlements/{uid}` and `billing/{uid}/events` in a transaction. |
| `payments` documents have a `product` field | This is the subscription product id (Premium / Pro), not a physical product (`functions/src/member/member.ts` `billing.history`). |

A search for `shipping`, `shipment`, `inventory`, `cart`, `sku`, `addToCart` in `src` and `functions/src` finds nothing.
Store and trainer commerce are post-launch in `docs/PRD.md` and `CLAUDE.md` (Phase 6).

## 2. Inventory table

| # | Area / feature | Status | Classification | Evidence (code; tests) | Notes |
|---|---|---|---|---|---|
| A1 | Sign-in: email + password, reset | INTEGRATION VERIFIED | completed | `src/data/auth.ts:273-281`, `SignInScreen.tsx`; Android API 34 emulator sign-up/sign-in (TEST-RESULTS A2, A5) | Reset email not checked in an inbox |
| A2 | Sign-in: Google | IMPLEMENTED (hidden) | partial | `auth.ts` (native plugin + popup/redirect) | Hidden since Phase 0 (P0-3); code kept. Root cause and fix plan: `docs/FITME_AUTH_MIGRATION.md` |
| A3 | Sign-in: Apple | BLOCKED | partial | `auth.ts:254-271`; shown only on iOS or when `VITE_APPLE_SIGN_IN=true` | Needs Apple Developer setup; iOS app not built |
| A4 | Sign-in: phone OTP | BLOCKED | partial | `auth.ts:283-300` | Test phone number must be added in Firebase console (TEST-RESULTS A4) |
| A5 | Guest (Anonymous Auth) + optional `contactEmail` | INTEGRATION VERIFIED | completed (Phase 0) | P0-1 to P0-6 above | Account linking for guests is planned (`docs/FITME_AUTH_MIGRATION.md`) |
| A6 | Account linking (second method on same account) | IMPLEMENTED | partial | `auth.ts` `withLinking` (line ~200-223) | Manual test pending (TEST-RESULTS A6) |
| A7 | Deactivated account message | INTEGRATION VERIFIED | completed | `functions/src/lib/callable.ts` `isDeactivated`, `userStatus/{uid}`; rules test | |
| B1 | Onboarding + targets (BMR, TDEE, calories, macros, fiber, water) | INTEGRATION VERIFIED | completed | `src/features/onboarding/Onboarding.tsx`, `src/domain/calculators.ts`; `src/domain/__tests__/calculators.test.ts`; `e2e/flow.cjs` (2164 kcal sample) | |
| B2 | Home dashboard | INTEGRATION VERIFIED | completed | `src/features/home/HomeScreen.tsx`; `e2e/web-app.cjs`, `e2e/features-21.cjs` "Home shows today's plan" | |
| C1 | Food logging (slots, edit, delete + undo, saved meals, recipes, custom foods, duplicates) | INTEGRATION VERIFIED | completed | `src/features/food/AddFoodSheet.tsx`, `FoodScreen.tsx`, `src/data/records.ts`; e2e food step | |
| C2 | Food search (USDA subset + curated + regional dishes, country ranking) | INTEGRATION VERIFIED | completed | `functions/src/foods/searchFunction.ts`, `search.ts`, `curated.ts`, `dishes.ts`; `functions/test/foodSearch.test.ts`; e2e searches "idli" | Household measures (katori, roti, bowl, glass) in `curated.ts` / `dishes.ts` |
| C3 | AI food photo scan (Premium) | BUILD VERIFIED | partial | `ScanFood.tsx` -> `analyzeFoodPhoto` (`functions/src/ai/foodPhoto.ts`, server Premium gate + daily limit); `functions/test/food.test.ts` | No recorded live Gemini run with a Premium user |
| C4 | AI food text estimate (Premium) | BUILD VERIFIED | partial | `analyzeFoodText` (`functions/src/ai/foodText.ts`) | Same as C3 |
| C5 | Barcode scan (Premium) | INTEGRATION VERIFIED | completed | `BarcodeScan.tsx` -> `lookupBarcode` (`functions/src/foods/barcode.ts`, FitMe DB then Open Food Facts); e2e "barcode: typed number..." | No daily rate limit on this callable |
| C6 | Micronutrients (Premium) | INTEGRATION VERIFIED | completed | `foodMicros/{id}` readable only with Premium/Pro (`firestore.rules` `hasPlan`); rules test "only active Premium / Pro users can read foodMicros" | |
| D1 | Water (quick add, custom, target, history, reminder action) | INTEGRATION VERIFIED | completed | `WaterPanel.tsx`, `waterActions.ts`; e2e water step; API 34 "Add 250 ml" from notification | |
| D2 | Weight + body measurements + plateau | INTEGRATION VERIFIED | completed | `BodyPanels.tsx`, `src/domain/progress.ts`; `progress.test.ts` | |
| D3 | Sleep (manual + device) | INTEGRATION VERIFIED (manual) / IMPLEMENTED (device) | partial | `BodyPanels.tsx` sleep panel; `healthSync.ts:178-188` | Device sleep and sleep stages AWAITING HARDWARE VERIFICATION |
| D4 | Progress photos (private, compare, blur) | INTEGRATION VERIFIED | completed | `src/features/health/ProgressPhotos.tsx`, `src/data/progressPhotos.ts`; storage + firestore rules tests; e2e "progress photos" | |
| E1 | Steps: manual entry (web) | INTEGRATION VERIFIED | completed | `BodyPanels.tsx` steps; e2e "steps tab shows the web notice" | |
| E2 | Steps: on-device step counter (Android sensor / iOS motion) | IMPLEMENTED | partial | `src/data/steps.ts`, `android/.../steps/*.java`, `ios/App/App/FitMeStepsPlugin.swift` | AWAITING HARDWARE VERIFICATION |
| E3 | Health Connect / HealthKit sync (steps, distance, energy, HR, resting HR, HRV, SpO2, sleep, workouts, weight) | IMPLEMENTED | partial | `src/data/healthSync.ts` (`@capgo/capacitor-health`), `src/domain/healthSync.ts`; `healthSync.test.ts`; manifest `health.READ_*` | AWAITING HARDWARE VERIFICATION. HRV, SpO2 and sleep stages are saved to `healthDaily` but no screen shows them |
| E4 | Heart rate card | IMPLEMENTED | partial | `src/features/health/HeartRateCard.tsx` reads `healthDaily` | Needs device data; AWAITING HARDWARE VERIFICATION |
| E5 | Cloud wearables (Garmin, Oura, WHOOP, Polar, Fitbit...) via Open Wearables | BLOCKED | partial | `functions/src/wearables/openWearables.ts`, `src/features/settings/CloudWearables.tsx`; flag `cloudWearables` off by default | No Open Wearables server deployed; `serverConfig/openWearables` and `OPEN_WEARABLES_API_KEY` not set. AWAITING HARDWARE VERIFICATION |
| F1 | Workouts: library browse, session timer, sets/reps/weight, rest timer, history | INTEGRATION VERIFIED | completed | `WorkoutsScreen.tsx`, `session.ts`, `src/domain/workouts.ts` (MET); e2e opens workouts | Saved custom routines not built |
| F2 | GPS route tracking (walk / run / ride) | IMPLEMENTED | partial | `RouteTracker.tsx`, `RouteMap.tsx` (Leaflet), `src/domain/route.ts`; `route.test.ts`; `e2e/route-gps.cjs` | Outdoor walk test is manual (TEST-RESULTS D2). AWAITING HARDWARE VERIFICATION |
| F3 | Android live workout notification (Pause / Resume / Stop) | INTEGRATION VERIFIED | completed | `android/.../notify/LiveNotification.java`, `src/data/notify.ts`; API 34 emulator (TEST-RESULTS D1) | Emulator only |
| F4 | Nova Bar (live activity pill) | INTEGRATION VERIFIED | completed | `src/app/NovaBar.tsx`; e2e "Nova Bar shows a running workout with pause" | |
| F5 | Exercise library (102 exercises in Firestore `exercises`) | IMPLEMENTED | partial | `functions/src/exercises/library.ts` (seed data, loaded by `functions/src/scripts/seed.ts`); read in `WorkoutsScreen.tsx` | No videos/images; instructions "approved later"; only 1-2 Indian items (Surya Namaskar, Anulom Vilom). Not checked whether production is seeded |
| F6 | Yoga module | NOT STARTED | missing | Only 8 `yoga` + 8 `stretching` rows inside the exercise library and a "yoga" filter chip (`WorkoutsScreen.tsx:69`) | No sequences, breathing timer, levels or safety notes |
| G1 | Diabetes / glucose logging | NOT STARTED | missing | No `glucose` anywhere in `src` or `functions/src` (only safety words in `functions/src/ai/safety.ts`) | `health.READ_BLOOD_GLUCOSE` is removed in the manifest on purpose |
| G2 | Medication tracking / reminders | NOT STARTED | missing | No code | |
| G3 | Reminders (water, meals, workout, sleep, weigh-in, planner, summary) | INTEGRATION VERIFIED | completed | `src/domain/reminders.ts` (15 tests), `src/data/reminders.ts`, `ReminderSettings.tsx`, `android/.../notify/*`; API 34 emulator fired a real reminder | Tier Free. No medication category |
| G4 | Push (server messages, announcements, release notices) | IMPLEMENTED | partial | `src/data/push.ts` -> `memberAction push.register` -> `users/{uid}/settings/push`; `functions/src/lib/push.ts`, `releases/announce.ts` | Delivery to a real phone is a manual check |
| H1 | Planner (add, edit, repeat, done/skip, move, missed-items review) | INTEGRATION VERIFIED | completed | `PlannerScreen.tsx`, `PlanItems.tsx`, `src/domain/planner.ts`; `planner.test.ts`; e2e planner step | Pro gating is UI-only (`useCanUse('planner')`); rules allow any owner to write `schedule` |
| H2 | AI hub: meal plan, workout, week plan (auto-planner) | BUILD VERIFIED | partial | `src/features/ai/AiHubScreen.tsx` -> `aiGenerate` (`functions/src/ai/generate.ts`, Pro gate); `functions/test/generate.test.ts` | Live generation with a Pro user not recorded |
| H3 | Jai and Jaya text chat | BUILD VERIFIED | partial | `CoachSheet.tsx` -> `coachChat` (`functions/src/ai/coach.ts`, `personas.ts`, `safety.ts`, `context.ts`); `safety.test.ts`, `context.test.ts`, `provider.test.ts`; rules: client cannot write messages | No recorded live Gemini conversation in tests |
| H4 | Jai and Jaya voice (speech in, speech out) | BUILD VERIFIED | partial | `src/features/coach/voice.ts` (`@capacitor-community/speech-recognition`, `text-to-speech`, Web Speech) | Microphone test on a phone not done. iOS `Info.plist` has no microphone / speech usage text (would crash on iOS) |
| H5 | Reports + PDF (week / month / year) | INTEGRATION VERIFIED | completed | `ReportsCard.tsx`, `reportPdf.ts` (jsPDF), `src/domain/report.ts`; `report.test.ts`; e2e downloads a PDF | Pro gating is UI-only |
| I1 | Plans screen (no prices in app, opens website) | INTEGRATION VERIFIED | completed | `src/features/plans/PlansScreen.tsx`; `PlansScreen.test.tsx`; `src/test/no-prices.test.ts`; e2e | |
| I2 | Website checkout with Cashfree | BLOCKED | partial | `src/features/website/Checkout.tsx`, `src/data/cashfree.ts` -> `createCashfreeCheckout` / `verifyCashfreePayment` (`functions/src/billing/subscription.ts`), `cashfreeWebhook`; `functions/test/billing.test.ts` | Sandbox keys not saved (TEST-RESULTS Q6, Q7, Q11, Q12) |
| I3 | Entitlements (`entitlements/{uid}`, server-write) | INTEGRATION VERIFIED | completed | `functions/src/billing/store.ts` `applyBillingEvent`; `tests/integration/billing.test.ts`; rules tests | |
| I4 | Access stages (7-day Welcome Unlock, 30-day Free Trial) | INTEGRATION VERIFIED | completed | `functions/src/account/access.ts`, `lib/access.ts`; `access/{uid}`; `src/domain/__tests__/access.test.ts`; rules tests | Accounts with no verified email or phone always get fresh stages (see gap analysis) |
| I5 | Free Launch Mode (per country) | BUILD VERIFIED | completed | `functions/src/lib/policy.ts` `freeLaunchFor`; `src/domain/__tests__/policy.test.ts` | Country comes from the client-editable profile |
| I6 | RevenueCat / Apple IAP / Google Play Billing | NOT STARTED (client) / IMPLEMENTED (webhook) | missing integration | `revenuecatWebhook` exists; no `@revenuecat/*` package, no client code | |
| I7 | `startTrial` callable | IMPLEMENTED | dead code | `functions/src/billing/subscription.ts:29`; used only by `tests/integration/billing.test.ts`; no client caller | |
| I8 | Coupons | IMPLEMENTED | partial | `memberAction coupon.check`, `couponRedemptions`, Admin > Coupons | Depends on Cashfree (BLOCKED) |
| I9 | Ads (AdMob) | NOT STARTED | missing | No AdMob package or code | |
| J1 | Store | IMPLEMENTED ("Coming soon" + waitlist only) | completed (as designed) | See section 1 | No commerce |
| K1 | Admin panel (overview, users, finance, plans, trials, coupons, content, pages, strings, foods, testimonials, notifications, features, settings, integrations, support, releases, admins, logs, media) | INTEGRATION VERIFIED | completed | `src/features/admin/*`; `functions/src/admin/admin.ts`, `control.ts`; `tests/integration/adminControl.test.ts`; `e2e/admin-v4.cjs` | |
| K2 | Admin roles (superAdmin, admin, finance, content, support, moderator) via custom claim `role` | INTEGRATION VERIFIED | completed | `functions/src/lib/adminRoles.ts` (= `src/domain/adminRoles.ts`, mirror test), `lib/staff.ts` `requireSection`, `adminLogs`; rules test "a made-up role claim gives no staff access" | No nutritionist / coach / operations roles |
| K3 | Website contact form inbox for staff | IMPLEMENTED | missing integration | Website writes `contact_messages` (`ContactPage.tsx:61`); Admin Support reads only `contactMessages` (in-app form) (`functions/src/admin/control.ts:450`) | Website messages are stored but no admin screen shows them |
| K4 | Public account-deletion requests | IMPLEMENTED | missing integration | `DeleteAccountPage.tsx:26` writes `deletion_requests`; no admin screen or function reads it | Requests are never surfaced to staff |
| L1 | Testimonials (submit, review, publish) | INTEGRATION VERIFIED | completed | `TestimonialsScreen.tsx`, `functions/src/testimonials/testimonials.ts`, Storage `testimonials/{uid}/...`; rules tests | |
| L2 | Inbox + announcements | IMPLEMENTED | completed | `src/data/inbox.ts`, `announcements.ts`, `InboxButton.tsx`; rules test "inbox: owner reads and only marks read" | |
| M1 | Website pages (home, features, how it works, download, about, FAQ, pricing, contact, privacy, terms, refund, delete-account, /p/:slug) | INTEGRATION VERIFIED | completed | `src/app/WebsiteApp.tsx`, `src/features/website/*`, prerender `scripts/prerender-site.mjs`; live crawl 12 pages x 5 widths (TEST-RESULTS) | Website is English only (`site.en.json`) |
| M2 | Web update prompt (service worker) | INTEGRATION VERIFIED | completed | `src/app/UpdatePrompt.tsx`, `src/sw.ts`; `e2e/sw-update.cjs`; deploy workflow render check | |
| M3 | Android in-app APK updater | IMPLEMENTED | partial | `src/features/updater/InAppUpdateDialog.tsx`, `updateState.ts` (+test), `app_config/android`, `REQUEST_INSTALL_PACKAGES` | Real-phone upgrade test manual (TEST-RESULTS R4). Not allowed for a Google Play build |
| N1 | i18n | IN PROGRESS | partial | `src/locales`: en 1349 keys; hi 1034, te 1034, ar 1056, ta 1025; de/es/fr/id/pt 903; admin English only (657); website English only (452) | No Kannada (kn) or Malayalam (ml). Missing keys fall back to English |
| O1 | Settings: profile, units, language, theme, country, step goal, permissions, notifications | INTEGRATION VERIFIED | completed | `SettingsScreen.tsx`, `PermissionsSettings.tsx`, `ReminderSettings.tsx`; e2e settings + sign out | |
| O2 | Data export | INTEGRATION VERIFIED | partial | `functions/src/account/exportData.ts`; `tests/integration/callables.test.ts` "exports and then deletes" | Does not include access, grants, testimonials, contact messages, payments |
| O3 | Delete account | INTEGRATION VERIFIED | partial | `functions/src/account/deleteAccount.ts`; integration test | Leaves data behind in several collections (see master audit) |
| P1 | App Check | BLOCKED | partial | Client wiring `src/lib/firebase.ts:30-53`; server `ENFORCE_APP_CHECK = false` (`functions/src/lib/callable.ts:8`) | No reCAPTCHA Enterprise key in the production env; native plugin never initialised |
| P2 | Firestore / Storage Security Rules | INTEGRATION VERIFIED | completed | `firestore.rules`, `storage.rules`; 61 of 61 emulator tests passed in this audit | Gaps listed in master audit |
| Q1 | CI/CD | IMPLEMENTED | completed | `.github/workflows/ci.yml`, `deploy.yml`, `android-release.yml`, `jobs.yml`, `ios-testflight.yml` | Deploys go to fit-me1 (production) from the default branch; `main` is 42 commits behind |
| R1 | Android app (Capacitor 8, minSdk 26, target 36, 2.1.0 / 203) | INTEGRATION VERIFIED | partial | `android/app/build.gradle`, `AndroidManifest.xml`; release run emulator API 34 and API 29 | Not DEVICE VERIFIED. APK only (no AAB for Play) |
| R2 | iOS app | BLOCKED | partial | `ios/App` project exists (version 1.0 build 1), `ios-testflight.yml` manual workflow | No Apple account setup, no `GoogleService-Info.plist` in repo, missing microphone / speech permission texts |
| S1 | Crash / error reporting | IMPLEMENTED | partial | Analytics `exception` events `src/lib/errors.ts`; Crashlytics Gradle plugin in `android/app/build.gradle` | No JavaScript-to-Crashlytics bridge |
| S2 | Support diagnostics | IMPLEMENTED | completed | `src/lib/diagnostics.ts` -> `memberAction diagnostics.send` -> `diagnostics` | |

## 3. Counts

| Status | Count of rows above |
|---|---|
| INTEGRATION VERIFIED | 32 |
| BUILD VERIFIED | 6 |
| IMPLEMENTED | 18 |
| IN PROGRESS | 1 |
| NOT STARTED | 5 (yoga, glucose, medication, ads, RevenueCat client); guest auth done in Phase 0 |
| BLOCKED | 6 (Apple, phone OTP, cloud wearables, Cashfree checkout, App Check, iOS) |
| DEVICE VERIFIED / QA PASSED / QC PASSED / RELEASE READY | 0 |

Some rows hold two labels (for example manual vs device); they are counted once by their first label.
