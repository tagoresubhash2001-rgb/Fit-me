# FitMe user journey, A to Z (Phase 8, version 2.10.0)

This page follows one person from the first time they open FitMe to the day they leave. Each step lists the screen,
what happens, where the data goes, and how it is tested. Status labels follow `CLAUDE.md`.

"Web" means the live site https://fit-me1.web.app/app. "Android" and "iPhone" are the same app inside Capacitor.

## 1. First launch

| Step | What the person sees | Code | Status |
|---|---|---|---|
| Splash | Green F-dot logo on the cream background, no white flash | `index.html`, `src/app/Splash*` | QC PASSED (web) |
| Welcome | "Welcome to FitMe", tagline, **Get started** (guest, no password) and **I already have an account** | `src/features/auth/` | QC PASSED (web) |
| Language | Language picker at the top of the welcome screen and as onboarding step 1. The device language is the default. | `LanguagePicker.tsx`, `src/lib/i18n.ts` | QC PASSED (web) |
| Region | Country from the device and time zone, editable at onboarding step "region" and in Settings | `src/domain/locale.ts` | QC PASSED (web) |
| Accessibility | Follows the device text size, reduced motion and dark mode. Keyboard use and screen reader labels are checked. | `e2e/a11y-keyboard.cjs` | BUILD VERIFIED |

Google Sign-In is hidden (`AUTH_GOOGLE_ENABLED=false`). The code is kept. See `FITME_AUTH_MIGRATION.md`.

## 2. Onboarding

The steps are, in order: language, email, consent, about you, goal, food, routine, region, targets
(`src/features/onboarding/Onboarding.tsx`).

- **Guest identity.** Firebase Anonymous Auth gives each person a private user id. It stays after the app restarts. The data is owner-only by Security Rules.
- **Email (optional).** It is saved as `contactEmail` with `emailVerified: false`. It is not an account.
- **Consent.** Two boxes must be ticked: the health disclaimer and the privacy policy. The version and time are saved in `users/{uid}/settings/consents`.
- **About you.** Date of birth, sex, height and weight, in metric or imperial units.
- **Goal.** Goals that conflict (for example, lose weight and gain weight) cannot be chosen together.
- **Food.** Diet, allergies and restrictions.
- **Routine.** Activity level, and meal and sleep times. The reminders use these.
- **Region.** Country, state, units, currency and week start.
- **Targets.** Calories, protein, carbs, fat, fibre, water and steps.
  - These come from Mifflin-St Jeor and the activity factor (`src/domain/calculators.ts`, unit tested).
  - If the person skips the profile steps, general targets are shown, with an "Add my details" card on Home.

Tested by `e2e/web-app.cjs` and `e2e/guest-auth.cjs` in CI, on chromium, firefox and webkit. Status: QC PASSED (web).

## 3. Permissions (asked in context, each with a "why")

FitMe never asks for every permission at the start. A short explanation (the primer) shows the first time a feature
needs the permission (`PermissionPrimer.tsx`). The person can say "Not now". Every permission can be reviewed later in
Settings → Permissions.

| Permission | When it is asked | Why (shown to the person) | Status |
|---|---|---|---|
| Camera / photos | Scan a meal, or take a profile or testimonial photo | Meal photos are not stored | Web: QC PASSED. Android: BUILD VERIFIED |
| Notifications | Turning on reminders | Meal, water, workout, sleep and medicine reminders | Web: QC PASSED. Android: BUILD VERIFIED |
| Activity / motion | Counting steps on the phone | Steps without a watch | AWAITING HARDWARE VERIFICATION |
| Health Connect / HealthKit | Connecting a health app in Devices | Read-only: steps, heart rate, sleep, workouts, weight | AWAITING HARDWARE VERIFICATION |
| Location | Starting a GPS route (walk, run, cycle) | Distance and route map, only while recording | Web: QC PASSED (emulated GPS) |
| Microphone | Voice input to the coach | The person confirms what was heard before anything is saved | BUILD VERIFIED |
| Bluetooth | Not used | FitMe does not connect to devices over Bluetooth. Watches connect through Health Connect, HealthKit or the vendor's cloud. | Not applicable |

## 4. Personalisation

- Targets update when the profile changes ("Recalculate targets").
- Meal plans follow diet, allergies, restrictions, cuisine and country (`FITME_NUTRITION_SYSTEM.md`).
- Fitness plans follow goal, level, age, free days and the health limits the person entered.
- Yoga suggestions follow level and the safety check (`settings/yogaSafety`).
- Language, units, date and number formats, and week start follow the person's settings.
- **Care team (2.11.0).** If FitMe assigns a nutritionist or fitness coach, the person decides in Settings → Care
  team whether they may see their records. Nothing is shared until they say yes, and they can stop at any time. Every
  view is logged. See `FITME_ADMIN_RBAC.md`.

## 5. Daily use

| Area | Screen | Data (owner-only) | Tests | Status |
|---|---|---|---|---|
| Dashboard | Home | reads all of the logs below | `web-app.cjs` | QC PASSED (web) |
| Steps | Health → Steps | `stepLogs`, `healthDaily` | `health.cjs` | Web QC PASSED; device AWAITING HARDWARE VERIFICATION |
| Food | Food | `foodLogs`, `savedMeals`, `recipes`, `customFoods` | `features-21.cjs` | QC PASSED (web) |
| Workout | Workouts, timer, exercise library | `workoutLogs` | `timer.cjs`, `exercises.cjs` | QC PASSED (web) |
| Yoga | Yoga | `yogaRoutines`, `workoutLogs` | `yoga.cjs` | QC PASSED (web) |
| Health | Health (heart, metrics, watches) | `healthDaily` | `health.cjs` | Web QC PASSED; watches AWAITING HARDWARE VERIFICATION |
| Water | Home and Health | `waterLogs` | `web-app.cjs` | QC PASSED (web) |
| Sleep | Health → Sleep | `sleepLogs` | `web-app.cjs` | QC PASSED (web) |
| Blood sugar | Glucose | `glucoseLogs`, `settings/glucose` | `care.cjs` | QC PASSED (web) |
| Medicines | Medicines | `medications`, `medicationDoses` | `care.cjs` | QC PASSED (web) |
| Plans | Planner → Create a plan | `mealPlans`, `fitnessPlans`, `plans` | `plans.cjs` | QC PASSED (web) |
| Progress | Health → Progress, reports, photos | `weightLogs`, `progressPhotos`, `reports` | `web-app.cjs` | QC PASSED (web) |

Every value shows where it came from: Measured, Device-derived, Estimated or Manual entry (`provenance.*`).

## 6. Reminders

- Set in Settings → Reminders, from the person's routine.
- Covers meals, water, workout, sleep, weigh-in and medicines.
- On the phone: local notifications. On the web: browser notifications while the site is open.
- Push from the server needs Cloud Functions: BLOCKED (billing off on fit-me1).

## 7. Leaving FitMe (offboarding)

Settings → Privacy and data → **Leaving FitMe** lists the steps in order:

1. **Download your data.**
   - JSON: the full copy, in the same shape as the server export.
   - CSV: a spreadsheet with one row per record field: collection, id, date, field, value.
   - Covers the profile, every log and plan, medicines, settings, consents, coach chats, inbox, plan interest, store waitlist and plan status.
   - Progress photos are listed by their storage path. The person can save each photo from the app.
   - A PDF health report is also available in Health → Reports.
2. **Disconnect devices.** Settings → Devices.
3. **Turn off permissions.** Settings → Permissions, or the phone's settings.
4. **Cancel a store subscription.** Plans bought in Google Play or the App Store are cancelled in the store. Deleting the account does not cancel them. Paid plans are not on sale yet.
5. **Delete account.** The person types DELETE to confirm. Then FitMe deletes:
   - every document under `users/{uid}` (all logs, plans, medicines, settings, inbox, coach chats)
   - the store waitlist and plan-interest records
   - the progress photos and profile photo in Storage
   - the profile, and finally the sign-in account

**How deletion runs.**

- The `deleteAccount` Cloud Function is used first.
- While functions cannot run (billing off), the app does the same deletion itself, using only owner-only Security Rules (`src/data/offboarding.ts`). Export works the same way.
- If the phone's sign-in is too old to delete the sign-in account itself, the data is still deleted, and the empty guest account is removed by the guest clean-up.

**What is kept, and why.**

- Records only the server can write hold no health data:
  - plan status (`entitlements`)
  - billing records (`billing`)
  - daily AI usage counters (`usage`)
- The server deletes them when `deleteAccount` runs.
- Payment records that tax law requires (invoices from Cashfree, Google or Apple) are kept by those payment companies, not by FitMe.
- Firebase backups expire on their own schedule.

**Guest data lifecycle.**

- Guest data lives only in that guest account. Signing out of a guest profile means losing access, and the app warns about this first.
- The scheduled function `guestCleanup` (`functions/src/account/guestCleanup.ts`, unit tested) deletes a guest account and all its data when it has not been used for 180 days (never less than 90).
- It never touches:
  - accounts with an email, phone or Google sign-in
  - staff accounts
  - anyone with a paid or granted plan
- It deletes at most 200 accounts a day.
- **It is off by default.** It only counts and logs until an admin sets `appConfig/guestCleanup.enabled = true`.
- Deploying it is BLOCKED by billing, like all functions.

Tested by `e2e/offboarding.cjs` in CI:

- the functions are blocked in the browser
- JSON and CSV export are checked
- deletion is checked against the Firestore emulator
- the person ends up signed out

Status: INTEGRATION VERIFIED (emulator). Live: the app-side path runs on fit-me1 because functions are not deployed.

## 8. Languages

| Language | Share of app text translated | Notes |
|---|---|---|
| English | 100 % | Source |
| Telugu, Hindi, Tamil | 54 % | Core screens, settings, food, health, yoga and more |
| Kannada, Malayalam | 11 % | New in 2.10.0: home, settings, buttons, messages, goals, diet, errors |
| Spanish, Arabic and others | 44–51 % | |

- Any text that is not translated shows in English. It is never left blank.
- Fonts are Inter plus Noto Sans Telugu, Devanagari, Tamil, Kannada, Malayalam and Arabic.
- Arabic is shown right to left.
- **All translations except English are machine translations and need review by a native speaker**, especially medical words. Each new file says so in `_meta`.
- Food, exercise and yoga names can be found by English names, regional spellings and native script.

## 9. Responsive check

`e2e/responsive-journey.cjs` opens 12 main screens in en, te, kn, ml and ar, at:

- 320 px and 390 px phones
- a 390 px phone with 130 % text
- a 768 px tablet
- a 1280 px desktop

It looks for:

- sideways scrolling
- content past the screen edge
- broken images
- page errors
- small tap targets

The results are in `FITME_PROGRESS.md` (Phase 8).
