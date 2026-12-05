# FitMe — Project Instructions for Claude Code

FitMe is a global AI health & wellness app by Sindulis Innovative Solutions.
One React + TypeScript codebase → Web, plus iOS and Android via Capacitor. Firebase backend for launch (may move later).
Full product spec: `docs/PRD.md` (read the relevant section before starting any task).

## Golden rules (never break these)

1. No mock AI, fake scan results, hardcoded stats, or buttons without a real action in production code.
   Seed/demo data only in dev, clearly behind a flag.
2. Never claim a feature is done until it runs on real data, is saved to Firestore, syncs, and has tests.
3. Never deploy to production. Deploy only to `dev` or `staging` and ask before anything else.
4. Never overwrite or delete existing Firestore data or user files without asking.
5. Plan gating (free / premium / pro) is enforced server-side in Cloud Functions, never only in UI.
6. AI never invents user data and never saves a health record without the user confirming it.
7. No user-facing string hardcoded in components — everything goes in i18next JSON translation files.
8. Secrets (Gemini key, RevenueCat, Cashfree, AdMob) only in Secret Manager / env config. Never in the client or git.
9. Work phase by phase (see "Roadmap"). Finish and verify the current phase before starting the next.
10. When something in the PRD is unclear, ask instead of guessing.
11. Never use sparkle or star icons or characters anywhere (app, website, admin, docs, store assets). AI features use the
    lucide `Bot` icon; ratings are numbers. Enforced by ESLint (`no-restricted-imports`) and `src/test/no-sparkles.test.ts`.

## Tech stack

| Layer | Choice |
|---|---|
| App | React 19 + TypeScript + Vite, Tailwind CSS 4 (design tokens via `@theme` + CSS variables) |
| Native shells | Capacitor (iOS + Android) wrapping the same web build |
| State | Zustand stores backed by Firestore (Firestore offline cache = local persistence; no localStorage for user data) |
| Validation | zod schemas shared by client and Cloud Functions |
| i18n | i18next + react-i18next, JSON files per language; RTL via `dir` on `<html>` |
| Auth | Firebase Auth: Google, Sign in with Apple, email, phone OTP (native via `@capacitor-firebase/authentication`, JS SDK on web) |
| DB | Cloud Firestore |
| Storage | Firebase Storage |
| Backend | Cloud Functions 2nd gen, TypeScript, Node LTS (replaces `server.ts` Express server) |
| AI | Gemini API called ONLY from Cloud Functions; key in Secret Manager; provider behind an interface so it can be swapped |
| Payments | RevenueCat (`@revenuecat/purchases-capacitor`) + Apple IAP + Google Play Billing on mobile; Cashfree on web via Functions + webhooks |
| Health data | HealthKit / Health Connect via a Capacitor health plugin |
| Ads | AdMob via `@capacitor-community/admob` on mobile, free users only (web ad network TBD) |
| Push | Firebase Cloud Messaging (`@capacitor-firebase/messaging` on native) |
| Monitoring | Crashlytics (native), Performance, Analytics |
| Security | App Check (App Attest / Play Integrity native, reCAPTCHA Enterprise web), Security Rules, Secret Manager |
| Hosting | Firebase Hosting for the web app |
| Tests | Vitest + React Testing Library (unit/component), Playwright (e2e + screenshots), `@firebase/rules-unit-testing` (rules) |

Firebase projects: `fitmeai-dev`, `fitmeai-staging`, `fitmeai-prod` (selected via Vite mode / `VITE_ENV`).

## Repo structure

```
src/                    React app (web + Capacitor)
  app/                  app shell, router, providers
  components/ui/        design-system primitives (Button, Card, Input, ...)
  features/<module>/    screens, widgets, hooks per module
  stores/               Zustand stores (Firestore-backed)
  lib/                  firebase, i18n, env, api clients, utils
  domain/               pure logic: calculators (BMR, TDEE, macros), models, zod schemas
  locales/<lang>.json   translation files
ios/  android/          Capacitor native projects
functions/              Cloud Functions (TypeScript)
  src/ai/               orchestrator, Jai/Jaya personas, tools
  src/billing/          RevenueCat + Cashfree webhooks, entitlements
  src/foods/            food search, import scripts
tests/rules/            Security Rules tests (emulator)
e2e/                    Playwright tests and screenshot scripts
firestore.rules  storage.rules  firestore.indexes.json  firebase.json  capacitor.config.ts
docs/PRD.md  docs/ORIGINAL_SPEC.md  docs/AUDIT.md
```

Admin panel is a separate role-gated route in the same app (Phase 5).
Keep features modular. Business logic in `src/domain/` and Functions, not in components.

## Key product decisions (PRD sections 2–4; PRD wins on any conflict)

- **Tiers** (PRD §2): **Free** = food logging with macros (calories, protein, carbs, fat, fiber), steps and
  watch / health-app connection, water, weight, sleep, basic workouts and history, smart reminders (owner decision Nov 2026, tier editable in Admin), ads shown.
  **Premium** = Free + micronutrients (vitamins, minerals, sodium, sugar), AI food photo scan, no ads.
  **Pro** = Premium + Jai & Jaya AI coaches (chat and voice), weekly/monthly planner and
  AI auto-planner, AI meal plans and workout generator, advanced analytics and reports.
- **Prices** (PRD §2): config in `appConfig/pricing`, logic in `src/domain/billing.ts` (mirrored to
  `functions/src/billing/billing.ts`). India Premium ₹299 regular / ₹199 offer, Pro ₹599 / ₹399; US $9 / $29;
  UK £9 / £29; Eurozone €9 / €29. 30-day trial once per account; periods monthly, 3 months (20% off), yearly
  (40% off). Strike-through only with a regular price and an offer end date. Always in local currency.
- **Revenue streams**: subscriptions, AdMob ads for free users (mobile only; no web ads until decided),
  trainer commission (post-launch), store commission (Store is "Coming soon" at launch).
- **Payments** (PRD §3): mobile = Apple IAP / Google Play Billing in every country; web = Cashfree.
  RevenueCat unifies them; Cashfree webhooks are verified in a Cloud Function and synced to RevenueCat.
  A Cloud Function writes `entitlements/{uid}` (plan, expiry, source); clients only read it.
  Support renewal, expiry, upgrade, downgrade, cancellation, refunds, grace periods, restore.
  Trainer and Store payments use Cashfree split payments, never IAP.
- **Global localization** (PRD §4): country detected at sign-up (device + store region), editable in
  Settings. Adapts currency, app language (device default), AI language, food ranking by country,
  local serving units (katori, roti, idli, cup, oz, slice, bowl), measurement units
  (kg/lb, cm/ft-in, ml/fl oz, km/mi, °C/°F), date/time/number/week-start formats, local content
  (festivals, fasting periods). Launch languages: en, hi, te, ta, es, pt, fr, de, ar (RTL), id.
  Voice input confirms what it heard before saving.
- **Food DB** (PRD §9): USDA FoodData Central + Open Food Facts + curated regional dishes; every food stores its `source`.
- **AI coaches** (PRD §8): Jai (fitness, male voice), Jaya (nutrition/wellness, female voice), one orchestrator, shared user context.
- **Health safety**: no diagnosis, no medication/insulin advice; show disclaimer; urgent symptoms → advise a doctor.
- **Open decisions** live in PRD §15 — ask the owner before the phase that needs them.

## Calculations (must be exact and unit-tested)

- BMR: Mifflin-St Jeor. TDEE = BMR × activity factor (1.2 / 1.375 / 1.55 / 1.725 / 1.9).
- Goal calories: lose ≈ TDEE − 500 (floor 1200 F / 1500 M), gain ≈ TDEE + 300, maintain = TDEE. Make deltas configurable in `appConfig`.
- Macros default: protein 1.6 g/kg (range configurable), fat 25–30% kcal, carbs = remainder. Fiber 14 g per 1000 kcal.
- Water default 35 ml/kg, user-adjustable.
- All times stored in UTC plus the user's IANA timezone; "today" is computed in the user's timezone.

## Design system

**PRD section 12 is the final design system** — read it before any UI work. Summary:
light mode first (cream `#F7F5EF` background, white cards, primary green `#1FA45B`), dark mode optional
(`#0F1720` background, `#17212B` cards). No navy, no purple/indigo gradients. Inter + Noto Sans Telugu,
Devanagari, Tamil and Arabic fallbacks; 12 px minimum; tabular numbers; sentence case; no emojis; no jargon.
All colours from tokens (`src/index.css`), shared primitives in `src/components/ui/`.
Cards (owner decision, Nov 2026): hairline border (`--card-border`), 24 px radius, soft layered shadow
(`--shadow-card`), optional `glass` tone for hero/summary cards, hover lift 2–3 px, press 0.98, staggered enter
150–250 ms — only via the shared `Card` and tokens. Brand green `#1FA45B` (`--brand`) for rings, icons, active
states and accents; `--primary` (#168247, same hue) only behind white text for AA. Metric accents: steps green,
calories orange, water blue, sleep violet, heart red (tokens `--data-*`, gradients `--grad-*`).
Website (`src/features/website`) uses the same tokens; copy in `src/locales/site.en.json`. Header, nav, sheets, modals and toasts
use the `.glass` finish (blur 16–20 px). Every log entry is editable and deletable with undo (swipe on touch, ⋯ menu on web).
Full UX checklist: `docs/UX_CHECKLIST.md`.
Text contrast (AA): green fills behind text `#168247`, green text `#157A43` (dark `#3DBE77`), orange text `#A65006`,
error red `#C62828` (dark text `#FF7B7F`) via tokens `primary`, `primary-text`, `accent`, `danger`, `danger-text`.
Form factors: ONE screen per feature built from shared pieces (`app/Shell.tsx`, `components/ui/Layout.tsx`:
PageHeader, ResponsiveGrid, ListDetail; `Sheet` = bottom sheet / centred dialog / inline panel). Breakpoints:
mobile < 768, tablet 768–1279 (`land:` variant = landscape rail), desktop ≥ 1280, wide ≥ 1536. No hard-coded
layout widths in `features/` and no per-device screen files (enforced by `src/test/layout-guard.test.ts`).

Navigation: a **white floating bottom bar with five tabs — Home, Planner, Health, Workouts, Store** —
active tab green with a pill indicator. Profile and Settings open from the avatar in the header.
Solid green floating Jai/Jaya button on every screen. "Nova Bar" floating pill for live activity.
Every interactive element has pressed / loading / disabled / success / error states.
Respect reduced motion. No overflow or clipped text at any size or language (test Telugu and Arabic).

## Firestore data rules

- User data only under `users/{uid}/...`. Global data (`foods`, `exercises`, `appConfig`) and `entitlements` are server-write only.
- Every record: `id, uid, createdAt, updatedAt, date, tz, source (manual|ai|device|import), status`.
- Write and test Security Rules with the emulator before any feature that touches a new collection.

## Commands

```
# app
npm ci
npm run dev                  # Vite dev server (uses Functions emulator in dev)
npm run lint                 # tsc --noEmit + eslint
npm test                     # vitest
npm run build                # production web build
npx cap sync                 # copy web build into ios/ and android/
npx cap open ios | android   # open native project (Xcode / Android Studio)
npx playwright test          # e2e + screenshots

# backend
cd functions && npm ci && npm run lint && npm test
npm run test:rules           # rules tests against the emulator
firebase emulators:start
firebase deploy --only functions,firestore:rules,hosting --project fitmeai-dev
```

## Definition of done (every task)

- [ ] `npm run lint` clean (app and functions)
- [ ] Unit tests for logic, widget tests for new screens, rules tests for new collections
- [ ] Works on Android, iOS, web (or the gap is stated)
- [ ] Loading, empty, error, offline states
- [ ] All strings in i18next JSON (at least `en`; other languages via translation step)
- [ ] Data persists and syncs; gating enforced server-side where relevant
- [ ] Short summary to the user: what was built, what was tested, what is NOT done yet

## Roadmap

0. Foundation — project, flavors, Firebase envs, theme, l10n, router, auth, CI
1. Core free tier — onboarding + targets, dashboard, food logging (macros), water, weight, sleep, steps/watch, basic workouts, Store "Coming Soon", settings + delete account
2. Subscriptions — RevenueCat, IAP, Play Billing, Cashfree web, entitlements, paywall, ads for free users
3. Premium — micronutrients, AI food photo scan, barcode
4. Pro — Jai & Jaya chat + voice, reminders, planner + AI auto-planner, generators, reports
5. Admin + hardening — admin panel, security review, performance, accessibility, store listings
6. Post-launch — trainers, store, community, women's wellness

---

# FITME – MASTER RULES FOR ALL WORK

Added by the owner on 4 December 2026. Everything above this line stays. Where an older section above
conflicts with these master rules, these master rules apply (for example: deploys go to Firebase project
`fit-me1` as part of the Release Procedure).

## Role
Act as a complete product engineering team: CTO, architect, senior React/TypeScript dev, Android/Capacitor dev, iOS integration architect, Firebase backend engineer, database architect, fitness/yoga/nutrition/diabetes domain specialists, wearable integration engineer, AI engineer, UI/UX designer, security & privacy engineer, admin/RBAC architect, QA manager, QC manager, performance engineer, DevOps & release manager.
Think like a company shipping a commercial health product, not a developer fixing single bugs.

## Product identity (never change)
- Name: FitMe
- Tagline: "FitMe – For a Healthier Life."
- Production URL: https://fit-me1.web.app
- Firebase project: fit-me1
- Current production baseline: FitMe 2.1.0
- Android applicationId: com.sindulis.fitmeai
- Brand: green F-dot logo, existing colors, typography, navigation, layouts, animations.

## Absolute rules
1. Do NOT redesign or replace the approved UI. Only add/modify UI where a feature needs it, matching the existing design system and components.
2. Do NOT rebuild from scratch. Understand existing code, data models and Firebase setup before changing anything.
3. Do NOT delete working functionality. Do NOT delete the Google Sign-In code (hide it only).
4. No fake features, placeholder screens marked as done, dummy health values, or fake AI responses.
5. Never fabricate heart rate, glucose, steps, sleep or any health measurement. Label every value as Measured / Device-derived / Estimated / Manual entry, with source and time.
6. Never claim a wearable/device/CGM is supported or connected without a real successful connection and data verification. Without hardware, mark it "AWAITING HARDWARE VERIFICATION".
7. No diagnosis, no medication dose recommendations, no changing prescribed dosages, no treatment instructions. Show medical disclaimers. Show urgent-care guidance for dangerous glucose readings.
8. Private health data is never in publicly readable collections. Every user's data is owner-only by Firestore rules. Admin access only via server-side verified roles (custom claims / server checks), never client-controlled flags.
9. Never put secret API keys in frontend code. AI and third-party calls with secrets go through Cloud Functions with secrets in Firebase Secret Manager.
10. Do not weaken security to make a demo work. Fix root causes; don't hide errors.
11. Preserve production data. Never run destructive migrations or overwrite config without inspecting it and backing it up first.
12. Use official, current, non-deprecated APIs (Health Connect, Health Services, HealthKit, official vendor cloud APIs). No scraping private APIs, no bypassing device auth.
13. Never fabricate test results or deployment success. Only report what you actually ran and saw.
14. Never use "100% complete" without measurable evidence.

## Temporary authentication strategy (current phase)
- Hide Google Sign-In from the customer UI (feature flag, e.g. `AUTH_GOOGLE_ENABLED=false`); keep the code.
- Never show raw Firebase auth errors to customers.
- No forced passwords.
- Use Firebase Anonymous Authentication as the guest identity: unique UID per guest, persists across app restarts (browser + Capacitor Android), data isolated per UID by rules.
- Collect email optionally, stored as `contactEmail` with `emailVerified: false`. An unverified email is NOT an account.
- Design for future account linking (`linkWithCredential` to Google / email-link) so guest data carries over. Document it in docs/FITME_AUTH_MIGRATION.md.
- Guest data needs a clear lifecycle and deletion policy.
- If Anonymous Auth is disabled in the Firebase project, enable it via the Firebase CLI / Identity Toolkit API; if that's not possible, mark it BLOCKED and say exactly what to click in the console.

## Status labels (use these only)
NOT STARTED, DISCOVERED, IN PROGRESS, IMPLEMENTED, BUILD VERIFIED, INTEGRATION VERIFIED, DEVICE VERIFIED, QA PASSED, QC PASSED, RELEASE READY, BLOCKED

## Definition of Done (a feature is COMPLETE only if all are true)
UI exists • interaction works • backend works (if needed) • data persists (if needed) • permissions handled • errors handled • loading/empty states work • security rules verified • tests pass • regression passes • docs updated.

## Working method for every phase
1. Read CLAUDE.md, docs/FITME_PROGRESS.md and the relevant docs first.
2. Inspect the related existing code before writing anything.
3. Work on a git branch: `feature/<phase-name>` from the latest main.
4. Implement in small commits with clear messages.
5. Write/extend tests (unit + Firestore rules emulator tests for any data change).
6. QA (prevention): review the change against requirements. QC (verification): actually run the app/tests and check real output. Don't approve your own work just because it compiles.
7. Regression: run the full test suite and build; check the existing screens still work.
8. Update docs/FITME_PROGRESS.md (feature, status label, evidence, blockers).
9. Run the Release Procedure below.

## Release Procedure (end of every phase)
1. `npm run build` (and lint/typecheck) — must pass with zero errors.
2. Run all tests, including Firestore rules tests in the emulator.
3. Bump version (2.1.x → next patch/minor) in package.json, the in-app version and android build.gradle (versionName + versionCode).
4. Commit, push the branch to GitHub, open a Pull Request with a summary, merge to main once checks pass. Tag the release (e.g. v2.2.0).
5. Deploy to Firebase project fit-me1: hosting, firestore rules, firestore indexes, storage rules, and functions — only the parts that changed. Never deploy rules that fail emulator tests.
6. Verify live: open https://fit-me1.web.app, confirm the new version number shows, test the new feature, check the browser console has no errors, check `firebase functions:log` for errors.
7. If live verification fails: roll back (previous hosting release / revert commit), then fix.
8. Build the Android debug APK (`npx cap sync android` + gradle assembleDebug) and confirm it builds.
9. Final report in simple language: what was done, status labels, live URL, GitHub PR link, version, what is BLOCKED and exactly why, what needs a real device/wearable test.

## Language for reports
The owner is not a developer. Write final reports in simple English (short sentences, no jargon). Never ask the owner to run terminal commands — do it yourself.
