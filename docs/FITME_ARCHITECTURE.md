# FitMe architecture (current)

Audit date: 5 December 2026. Describes the committed code at `14c8fcd` (default branch `ccr-e653337b-g4rwtg`,
production 2.1.0 on Firebase project `fit-me1`). Uncommitted guest-auth work in the checkout is not described.
No secret values appear in this document; only the names of variables and secrets.

## 1. System overview

```mermaid
flowchart LR
  subgraph Clients
    WEB["Web app + website<br/>React 19, Vite, PWA service worker<br/>fit-me1.web.app (/ site, /app member app, /admin)"]
    AND["Android app<br/>Capacitor 8 WebView<br/>com.sindulis.fitmeai 2.1.0"]
    IOS["iOS app<br/>Capacitor project only<br/>(not built or published)"]
  end

  subgraph Firebase["Firebase project fit-me1"]
    HOST["Hosting<br/>static dist + rewrites + CSP"]
    AUTH["Auth<br/>email, Google, Apple, phone"]
    FS["Cloud Firestore<br/>offline cache on clients"]
    ST["Cloud Storage<br/>photos, media, APKs"]
    FN["Cloud Functions gen2<br/>asia-south1, Node 22"]
    FCM["Cloud Messaging"]
    AC["App Check<br/>(wired, NOT enforced)"]
    GA["Analytics"]
    SM["Secret Manager"]
  end

  subgraph External
    GEM["Google Gemini API<br/>gemini-2.5-flash"]
    OFF["Open Food Facts"]
    USDA["USDA FoodData Central<br/>(import scripts, build time)"]
    CF["Cashfree PG"]
    RC["RevenueCat<br/>(webhook only)"]
    OW["Open Wearables<br/>(not deployed)"]
    HC["Health Connect / HealthKit<br/>(on device)"]
    OSM["OpenStreetMap tiles"]
  end

  WEB --> HOST
  WEB & AND --> AUTH
  WEB & AND --> FS
  WEB & AND --> ST
  WEB & AND -->|httpsCallable| FN
  AND --> HC
  AND -->|push token| FN
  FCM --> WEB & AND
  FN --> FS & ST & AUTH & FCM & SM
  FN --> GEM
  FN --> OFF
  FN --> CF
  CF -->|webhook| FN
  RC -->|webhook| FN
  FN -.-> OW
  USDA -.->|scripts/build-foods| FS
  WEB & AND --> OSM
  WEB -->|checkout SDK| CF
  GH["GitHub Actions"] -->|deploy, jobs, APK release| Firebase
```

Key facts:
- One React + TypeScript code base serves the website (`/`), the member web app (`/app`), the admin panel (`/admin`)
  and the Android WebView build (`webDir: dist`).
- Secrets live only in Secret Manager and are read by Cloud Functions; the client has only public Firebase web config.
- App Check client code exists but enforcement is off (`ENFORCE_APP_CHECK = false`).
- Background jobs run hourly from GitHub Actions (`jobs.yml` -> `functions/lib/scripts/run-jobs.js`), not from Cloud
  Scheduler (the deploy workflow sets `SCHEDULED_FUNCTIONS=off`, so `trialReminders` is normally not deployed).

## 2. Module map

### 2.1 `src/` (client)

| Folder | Purpose | Main files |
|---|---|---|
| `src/app` | Shell, router, gates, website app, update prompt, Nova Bar, notifications sync | `App.tsx`, `WebsiteApp.tsx`, `Shell.tsx`, `Gates.tsx`, `NovaBar.tsx`, `UpdatePrompt.tsx`, `routes.ts` |
| `src/components/ui` | Design-system primitives (Card, Button, Sheet, Layout, charts, rings) | `index.ts` |
| `src/data` | Firebase access layer (records, auth, health sync, steps, reminders, push, photos, cashfree, inbox) | `records.ts`, `auth.ts`, `healthSync.ts`, `steps.ts`, `reminders.ts`, `push.ts`, `progressPhotos.ts`, `foods.ts` |
| `src/domain` | Pure logic + zod models (calculators, dates, units, planner, reminders, report, billing, policy, access, roles) | `calculators.ts`, `models.ts`, `planner.ts`, `reminders.ts`, `policy.ts`, `billing.ts`, `adminRoles.ts` |
| `src/features/*` | Screens: admin, ai, auth, coach, common, food, health, home, inbox, onboarding, pages, permissions, planner, plans, reports, settings, store, testimonials, updater, website, workouts | see `FITME_FEATURE_INVENTORY.md` |
| `src/lib` | firebase init, env, i18n, platform, errors, diagnostics, app paths | `firebase.ts`, `env.ts`, `i18n.ts` |
| `src/stores` | Zustand UI state (theme, ui) | |
| `src/locales` | i18next JSON: en, hi, te, ta, ar, es, pt, fr, de, id + `admin.en.json`, `site.en.json` | |
| `src/sw.ts` | Workbox service worker, web push display | |
| `src/test` | Repo-wide guard tests (no sparkles, no prices, layout guard) | |

### 2.2 `functions/src/` (server)

| Folder | Purpose |
|---|---|
| `ai/` | Gemini provider behind an interface (`provider.ts`, `runtime.ts`), personas, safety filter, user context, coach chat, food photo / text analysis, generators |
| `account/` | access stages (`access.ts`), delete account, export data, one-time web links |
| `admin/` | legacy admin callables (`admin.ts`), single `adminAction` router (`control.ts`), notifications, Secret Manager integration |
| `billing/` | pricing, Cashfree API, mappers, webhooks, entitlement store (`store.ts`), checkout (`subscription.ts`), trial reminders |
| `foods/` | food catalog build, search index, curated and regional dishes, barcode lookup, USDA import helpers |
| `exercises/` | exercise library seed data (102 rows) |
| `lib/` | admin SDK, callable options, entitlements and policy, roles + staff, rate limit, push, features flags, app config schemas |
| `member/` | `memberAction` router (diagnostics, contact, coupon check, billing history and receipt, push registration) |
| `releases/` | APK download redirect, release announcement |
| `testimonials/` | submit, withdraw, review |
| `wearables/` | Open Wearables bridge |
| `scripts/` | seed, seed-foods, seed-billing, build-foods, fetch-off, migrate-v4, bootstrap-admin, run-jobs (CLI, not deployed) |

### 2.3 Native

| Path | Purpose |
|---|---|
| `android/app/src/main/java/com/sindulis/fitmeai/notify/` | Notification channels, reminder actions (Add water, Snooze, Done), live workout notification |
| `android/app/src/main/java/com/sindulis/fitmeai/steps/` | `FitMeSteps` plugin: on-device step counter, battery optimisation prompt, APK install for the updater |
| `ios/App/App/FitMeStepsPlugin.swift` | iOS motion step counter |

## 3. Cloud Functions (all region asia-south1)

All callables use `callableOptions()` (`functions/src/lib/callable.ts`): `maxInstances: 2`, `cpu: 'gcf_gen1'`
(fractional CPU, one request at a time per instance), App Check not enforced.

| Function | Trigger | Purpose |
|---|---|---|
| `healthCheck` | HTTPS request | Deploy smoke test |
| `coachChat` | Callable | Jai / Jaya chat (Pro, rate limited, safety rules), writes `users/{uid}/aiThreads/*/messages` |
| `aiGenerate` | Callable | Meal plan, workout, week plan drafts (Pro) |
| `analyzeFoodText` | Callable | Food text to nutrition ranges (Premium) |
| `analyzeFoodPhoto` | Callable | Photo to food items with ranges (Premium) |
| `searchFoods` | Callable | Food search (1 GiB, max 3 instances) |
| `lookupBarcode` | Callable | FitMe DB then Open Food Facts (Premium) |
| `deleteAccount` | Callable | Deletes user data, files and Auth user |
| `exportData` | Callable | JSON export incl. signed progress-photo links |
| `onUserCreated` | Auth user create (v1 trigger) | Creates `access/{uid}` free stages |
| `getAccess` | Callable | Returns access stage info |
| `startTrial` | Callable | Store trial (no client caller) |
| `manageSubscription` | Callable | Cancel / manage plan |
| `createCashfreeCheckout` | Callable | Creates Cashfree order, `billingOrders/{id}` |
| `verifyCashfreePayment` | Callable | Verifies order with Cashfree and grants plan |
| `createWebLink`, `redeemWebLink` | Callable | One-time sign-in link app -> website (`webLinks`) |
| `revenuecatWebhook` | HTTPS request (public) | RevenueCat events -> entitlements (no client SDK yet) |
| `cashfreeWebhook` | HTTPS request (public) | Signed Cashfree events -> fulfilment |
| `trialReminders` | Scheduler (daily 10:00 IST) | Exported only when `SCHEDULED_FUNCTIONS != 'off'` |
| `submitTestimonial`, `withdrawTestimonial`, `reviewTestimonial` | Callable | Testimonial workflow |
| `adminOverview`, `adminListUsers`, `adminGetUser`, `adminSetUserDisabled`, `adminSetRole`, `adminRevokeMySessions`, `adminSavePricing`, `adminSavePlans`, `adminSaveFeatures`, `adminSaveContent`, `adminSaveAppSettings`, `adminSaveAccess`, `adminSaveFood`, `adminReviewFoodSuggestion` | Callable | Admin (role checked by `requireSection`, logged to `adminLogs`) |
| `reportAiFood` | Callable | Member reports a wrong AI food -> `foodSuggestions` |
| `adminAction` | Callable | One router for all newer admin actions (analytics, finance, coupons, notifications, integrations, support, releases, logs ...) |
| `memberAction` | Callable | Member router: diagnostics, contact, coupon check, billing history / receipt, push registration |
| `wearablesStatus`, `wearablesConnect`, `wearablesDisconnect`, `wearablesSync` | Callable | Open Wearables (reports `not_configured`) |
| `androidDownload` | HTTPS request (public, Hosting rewrite `/download/android`) | Counts and redirects APK downloads |

Total exported: 45 (44 when scheduled functions are off).

## 4. Firestore collections (code + `firestore.rules`)

Legend: R = read, W = write, "server" = Cloud Functions / Admin SDK only (rules deny clients).

### 4.1 Per-user data

| Path | Client access (rules) | Written by |
|---|---|---|
| `users/{uid}` (profile) | Owner R/W/delete; cannot set `role, roles, plan, entitlement, isAdmin, deletedAt`; photo must be own file | Client (`src/data/auth.ts saveProfile`) |
| `users/{uid}/foodLogs, waterLogs, workoutLogs, weightLogs, sleepLogs, stepLogs` | Owner R/W/delete; `validRecord` (id, uid, createdAt, updatedAt, date, tz, source, status); uid and createdAt immutable | Client; server also writes `stepLogs/cloud-*` (wearables) |
| `users/{uid}/schedule` | Same as logs | Client (planner, AI hub) |
| `users/{uid}/savedMeals, recipes, customFoods` | Same as logs | Client; server reads `customFoods` (`reportAiFood`) |
| `users/{uid}/healthDaily` | Same as logs | Client (`healthSync.ts` `device-*`), server (`cloud-*`) |
| `users/{uid}/progressPhotos` | Same + path must be `users/{uid}/progressPhotos/{id}.jpg`, pose front/side/back | Client |
| `users/{uid}/plans, habits, reports` | Allowed by rules | Nothing writes them (unused) |
| `users/{uid}/settings/{consents, notifications, devices, privacy}` | Owner R/W | Client |
| `users/{uid}/settings/push` | Server only | `memberAction push.register` |
| `users/{uid}/inbox/{id}` | Owner R, delete, update `readAt` only | Server (support replies, stage, plan, release notices) |
| `users/{uid}/aiThreads/{coach}/messages/{id}` | Owner R/delete; no client write | `coachChat` |
| `users/{uid}/notifications/*` | Server only | `billing/reminders.ts` |

### 4.2 Account, billing and access (server-written)

| Path | Client access | Notes |
|---|---|---|
| `access/{uid}` | Owner R | Free stages (Welcome Unlock, Free Trial) |
| `entitlements/{uid}` | Owner R | Plan, status, period, source, expiresAt, trialEndsAt, willRenew |
| `grants/{uid}` | Owner R | Admin free-access grants |
| `userStatus/{uid}` | Owner + staff R | Deactivation |
| `billing/{uid}`, `billing/{uid}/events/{id}` | None | Trial use, idempotent store events |
| `billingOrders/{orderId}` | None | Cashfree orders |
| `payments/{id}` | None (members see own via `memberAction`) | Payment records |
| `coupons/{code}`, `couponRedemptions` | None | |
| `trialRegistry/{hash}` | None | One free-stage set per verified email / phone |
| `usage/{uid}_{key}_{day}` | None | Daily rate limits |
| `aiUsage` | None | AI call log |
| `webLinks/{id}` | None | One-time links |
| `wearableLinks/{uid}`, `serverConfig/*` | None | Open Wearables mapping and config |
| `storeWaitlist/{uid}` | Owner create/R/delete | Store "Notify me" |
| `planInterest/{uid}` | Owner create/update/R/delete | Legacy plan interest |

### 4.3 Global and public content

| Path | Client access | Written by |
|---|---|---|
| `foods/{id}` | Signed-in R | Seed scripts, `adminSaveFood`, barcode (`off-*`) |
| `foodMicros/{id}` | Premium / Pro R (rules check entitlements + access) | Seed scripts, barcode |
| `exercises/{id}` | Signed-in R | `scripts/seed.ts` |
| `appConfig/{app, content, strings, features, pricing, plans, policy}` | Public R | Admin functions |
| `appConfig/{access, billing, foodIndex, ...}` | Signed-in R | Admin functions, scripts |
| `appConfigVersions/*` | Staff R | Admin functions |
| `pages/{slug}` | Public R when `published == true` | `adminAction` |
| `announcements/{id}` | Signed-in R | `adminAction` |
| `publicTestimonials/{id}` | Public R | `reviewTestimonial` |
| `testimonials/{id}` | Author + staff (not finance) R | Testimonial functions |
| `app_config/{android, ios}` | Public R; superAdmin / admin W (direct client write, not via a logged function) | Admin > Releases, release workflow |
| `app_downloads/*` | Staff R | `androidDownload` |

### 4.4 Staff and support

| Path | Client access | Written by |
|---|---|---|
| `staff/{uid}` | Staff R | `adminSetRole` |
| `adminLogs/*` | superAdmin, admin, finance R; immutable | `logAdmin` |
| `foodSuggestions/*` | superAdmin, admin, content, support, moderator R | `reportAiFood` |
| `contactMessages/*` | None (admin reads via `adminAction support.list`) | In-app contact (`memberAction contact.send`) |
| `contact_messages/*` | Public create (fixed shape); support roles R/update | Website contact form. Not shown in admin UI |
| `deletion_requests/*` | Public create; support roles R/update | Public delete-account page. Not shown in admin UI |
| `ios_waitlist/*` | Public create; staff R/delete | Old download page |
| `diagnostics/*` | None | `memberAction diagnostics.send` |
| `notifications/*`, `notifyTemplates/*` | None | Admin scheduled notifications |
| `webhookLogs/*` | None | Webhooks |

Everything else is denied by the final `match /{document=**}` rule. 31 composite indexes in `firestore.indexes.json`.

## 5. Cloud Storage paths (`storage.rules`)

| Path | Access |
|---|---|
| `users/{uid}/foodPhotos/{file}` | Owner R/W/delete; images up to 10 MB |
| `users/{uid}/progressPhotos/{id}.jpg` | Owner create/R/delete; JPEG up to 5 MB; no overwrite |
| `users/{uid}/profile/avatar-{time}.jpg` | Owner create/R/delete; JPEG up to 5 MB |
| `testimonials/{uid}/{id}/{before,after}.jpg` | Author write; author + staff R |
| `public/testimonials/{id}/*` | Public R; server write |
| `public/media/*` | Public R; superAdmin / admin / content upload images |
| `releases/FitMe-v*.apk` | Public R; superAdmin / admin upload |
| everything else | Denied |

## 6. Environment and configuration (names only)

| Where | Names |
|---|---|
| Client build env (`.env.*`, `deploy/write-web-env.mjs`) | `VITE_ENV`, `VITE_USE_EMULATORS`, `VITE_EMULATOR_HOST`, `VITE_FUNCTIONS_REGION`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`, `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` (empty in production), `VITE_APPCHECK_DEBUG_TOKEN`, `VITE_APPLE_SIGN_IN`, `VITE_APP_VERSION` (set to the git short SHA), `VITE_DISTRIBUTION` |
| Secret Manager (functions) | `GEMINI_API_KEY`, `CASHFREE_APP_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_LIVE_APP_ID`, `CASHFREE_LIVE_CLIENT_SECRET`, `REVENUECAT_WEBHOOK_AUTH`, `REVENUECAT_SECRET_KEY`, `OPEN_WEARABLES_API_KEY`; CI: `FITME_UPLOAD_KEYSTORE`, `FITME_UPLOAD_KEYSTORE_PASSWORD` |
| Functions env | `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `SCHEDULED_FUNCTIONS`, `DEV_GRANT_PLAN` (emulator only) |
| GitHub secrets | `FIREBASE_SERVICE_ACCOUNT` (fallback; WIF is primary), iOS: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_BASE64`, `IOS_PROFILE_NAME`, `IOS_DIST_CERT_P12_BASE64`, `IOS_DIST_CERT_PASSWORD`, `IOS_PROFILE_BASE64`, `IOS_GOOGLE_SERVICE_INFO_PLIST_BASE64` |
| Runtime config in Firestore | `appConfig/*` (features flags, pricing, plans, policy incl. Free Launch Mode, access stage days, app settings, strings), `serverConfig/openWearables` |
| Committed client config | `android/app/google-services.json` (public identifiers) |

## 7. CI/CD

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | Push to `main`, `ccr-**`; PRs | App: lint, unit tests, build. Functions: lint, tests, build. Emulator: rules tests, callable integration tests, web e2e (`web-app.cjs`, `features-21.cjs`) in Chromium, Firefox, WebKit |
| `deploy.yml` | Push to `main` or `ccr-e653337b-g4rwtg`; PR (Hosting preview); manual | Keyless WIF auth; deploys only changed parts to `fit-me1`: Hosting, Firestore rules + indexes, Storage rules, changed functions; smoke checks. Staging / production targets refuse to run (projects do not exist) |
| `android-release.yml` | Push to default branch; manual | Builds signed release APK (`assembleRelease`), registers key fingerprints, emulator tests on API 34 and 29, uploads APK to Storage, updates `app_config/android`, sends release notice |
| `jobs.yml` | Hourly cron, manual | Runs `run-jobs.js` (stage and trial reminders, due admin notifications) |
| `ios-testflight.yml` | Manual only | TestFlight build (needs Apple secrets; never run successfully per docs) |

Branches: default branch `ccr-e653337b-g4rwtg` = production code. `origin/main` (`690f916`, 2.0.1 era) is 42 commits
behind. Only tag: `v2.0.0`.

## 8. Data model (current)

Base record (zod `BaseRecord`, `src/domain/models.ts`; enforced by `validRecord` in rules):
`id, uid, createdAt, updatedAt, date (YYYY-MM-DD in user tz), tz (IANA), source (manual | ai | device | import),
status (active | deleted | planned | completed | skipped)`, plus `timeMinutes` (local minutes of day).
Deletes are soft (`status: 'deleted'`) so they can be undone; records stay until account deletion.

| Model | Key fields |
|---|---|
| `UserProfile` (`users/{uid}`) | uid, name, birthYear, birthDate, sex, heightCm, weightKg, targetWeightKg, activity, goal, goals, primaryGoal, dietType, allergies, restrictions, equipment, experience, work/sleep/wake minutes, country, region, regionCode, city, language, currency, units, heightUnit, weightUnit, volumeUnit, timezone, weekStart, coach, waterTargetMl, stepTarget, targets {bmi, bmr, tdee, calories, proteinG, fatG, carbsG, fiberG, waterMl}, onboardedAt, photoURL, photoPath |
| `FoodLog` | meal slot, food ref, quantity + unit, `Nutrients` (calories, protein, carbs, fat, fiber; micros only in `foodMicros`) |
| `WaterLog`, `WeightLog`, `SleepLog`, `StepLog` | amount ml; kg (+ waist/chest/hip); start/end minutes + duration; steps + distance |
| `WorkoutLog` | exercises with `WorkoutSet` (reps / time / weight), duration, MET kcal estimate, optional GPS route |
| `ScheduleItem` (`schedule`) | kind (workout, meal, water, sleep, task), date, time, repeat (none, daily, weekdays, weekly), seriesId, status |
| `healthDaily` | steps, distance, energy, heartRateAvg/Min/Max, restingHr, hrvMs, spo2, sleepMin + stage minutes (device) |
| `progressPhotos` | pose, path, weight, blur |
| Entitlement | plan (premium, pro), status (trialing, active, grace, cancelled, expired), period, source, expiresAt, trialEndsAt, willRenew |
| Access record | eligible, welcomePlan, welcomeEndsAt, trialPlan, trialEndsAt, remindersSent |

Not in the model today: glucose readings, medications, medication schedules, yoga sessions, heart-rate samples
(only daily aggregates), consent versions for DPDP, guest identity fields (`contactEmail`).
