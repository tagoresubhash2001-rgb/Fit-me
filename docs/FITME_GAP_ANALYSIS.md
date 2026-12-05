# FitMe gap analysis (owner roadmap vs code)

Audit date: 5 December 2026. Baseline: committed code at `14c8fcd` (production 2.1.0). Compared with the owner's
10-phase roadmap and the MASTER RULES in `CLAUDE.md`. Evidence paths are in `docs/FITME_FEATURE_INVENTORY.md` and
`docs/FITME_ARCHITECTURE.md`.

Gap size: **none** (nothing to build), **small** (under 2 days), **medium** (2-7 days), **large** (more than a week
or needs outside accounts / hardware / experts).

## Summary

| Phase | Theme | Overall gap |
|---|---|---|
| 1 | Data model, rules, App Check, guest auth | medium |
| 2 | Universal timer engine + walking / running / cycling | small to medium |
| 3 | Exercise library with regional / Indian exercises | medium |
| 4 | Yoga module | large |
| 5 | Steps, Health Connect, HealthKit, wearables, health dashboard | medium (code) + hardware |
| 6 | Diabetes glucose, medication, reminders | large |
| 7 | Nutrition DB with Indian measures, scanner, meal plans, personal planning | small to medium |
| 8 | Languages en/te/hi/ta/kn/ml, journey, offboarding / DPDP, responsive | medium to large |
| 9 | Admin RBAC (super admin, nutritionist, coach, support, operations) | medium |
| 10 | QA, QC, performance, release readiness | medium to large |

## Phase 1 - Data model, Security Rules, App Check, auth

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Common record shape (id, uid, timestamps, date, tz, source, status) | Done in `BaseRecord` and `validRecord` rule | none | - |
| Value provenance labels (Measured / Device-derived / Estimated / Manual entry, with source and time) | `source` is manual, ai, device, import; UI shows a device badge only | small | Add a `provenance` field (or map source + kind) and show the label and time on every value, including AI estimates and MET calories |
| Owner-only health data | All user data under `users/{uid}`, owner-only, 61 rules tests pass | none | Keep extending tests for every new collection |
| Admin access by server-verified role | Custom claim `role`, checked in Functions and rules | none | - |
| App Check | Client code present; `ENFORCE_APP_CHECK = false`; no reCAPTCHA Enterprise key; native plugin never initialised | medium | Register Play Integrity + App Attest + reCAPTCHA Enterprise in console, initialise native plugin, set site key, monitor, then enforce on callables, Firestore and Storage |
| Guest identity (Anonymous Auth), Google hidden | Done in Phase 0 (2.2.0); account linking for guests still to build | small (was medium) | Anonymous sign-in, persistence check on Android, `contactEmail` with `emailVerified: false`, Google behind a flag, linking plan in `docs/FITME_AUTH_MIGRATION.md`, guest data lifecycle and deletion policy, rules tests |
| Free-stage abuse with guests | `identityKey` is null for accounts without verified email or phone, so every new account gets Welcome Unlock + trial (`functions/src/account/access.ts`) | small | Decide policy for guests (for example: no Pro unlock until a verified identity, or device-bound limits) before guest launch |
| Plan country from client profile | `userCountry()` reads `users/{uid}.country`, which the user can edit | small | Store a server-side `billingCountry` (set once at sign-up / on payment) for Free Launch Mode, tier overrides and pricing |
| Unused rule surface | `plans`, `habits`, `reports` subcollections allowed but unused | small | Remove or use them |

## Phase 2 - Universal timer engine + walking / running / cycling

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Workout session timer (pause / resume, rest timer) | `src/features/workouts/session.ts`, `WorkoutsScreen.tsx` | small | Extract into one reusable timer engine (intervals, rounds, countdown, holds for yoga, rest) with tests |
| GPS route (walk, run, ride) | `RouteTracker.tsx` (background geolocation plugin), `RouteMap.tsx`, `src/domain/route.ts` + tests | small | Outdoor real-phone test; pace / splits; auto-pause; save route image |
| Live notification + Nova Bar | Android ongoing notification + in-app pill | small | iOS Live Activity (needs iOS app) |
| Interval / HIIT programs, Tabata | Not present | medium | Timer presets and voice cues |

## Phase 3 - Exercise library (regional / Indian)

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Library in Firestore | 102 exercises (`functions/src/exercises/library.ts`), seeded by script; filters by category | small | Confirm production seed; admin editor for exercises (today foods only) |
| Media (images, video, GIF) | None ("demo videos are added later") | medium | Licensed media, Storage paths, rules, lazy loading |
| Indian / regional exercises | Surya Namaskar, Anulom Vilom; no dand, baithak, traditional drills | medium | Curate with a fitness expert, translations, safety notes |
| Expert review flag | Comment says reviewer approves "later" | small | `reviewedBy`, `reviewedAt` fields and admin workflow |

## Phase 4 - Yoga module

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Yoga poses | 8 `yoga` + 8 `stretching` rows in the exercise library | large | Dedicated pose catalogue (Sanskrit + local names, levels, contraindications, images) |
| Sequences / sessions, breathing (pranayama) timer | None | large | Sequence builder, guided timer (uses Phase 2 engine), audio cues |
| Logging, history, streaks | Only as a generic workout log | medium | Yoga session log type, reports |
| Safety review | None | medium | Expert-reviewed content and disclaimers (pregnancy, injuries, BP) |

## Phase 5 - Steps, Health Connect, HealthKit, wearables, health dashboard

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Steps (manual, phone sensor) | Manual on web; on-device counter on Android / iOS | small | Real-phone verification (AWAITING HARDWARE VERIFICATION) |
| Health Connect / HealthKit read | Plugin code for steps, distance, energy, HR, resting HR, HRV, SpO2, sleep (+ stages), workouts, weight | small (code) | Real-phone test with Samsung Health / Wear OS / Apple Watch data (AWAITING HARDWARE VERIFICATION); Play Console health declaration |
| Health dashboard: heart rate | `HeartRateCard.tsx` (daily average + resting) | small | Show min/max, source, time; real data verification |
| HRV, SpO2, sleep stages on screen | Saved to `healthDaily` but not displayed | medium | Cards and trends with provenance labels and safe wording (no diagnosis) |
| Cloud wearables (Garmin, Oura, WHOOP, Polar, Fitbit, Withings) | Bridge code to Open Wearables; flag off; server not deployed | large | Deploy and secure Open Wearables, vendor developer agreements, OAuth apps, data verification per vendor |
| Watch apps (Wear OS / watchOS) | None | large | Out of current scope unless the owner asks |

## Phase 6 - Diabetes, glucose, medication, reminders

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Glucose logging (manual) | None; blood glucose permission removed from manifest | large | `glucoseLogs` model (value, unit mg/dL or mmol/L, context fasting / pre / post meal, provenance), rules + tests, charts, export |
| Dangerous reading guidance | None | medium | Thresholds reviewed by a clinician; urgent-care message for very low / high values; no dose advice |
| CGM / meter integration | None | large | Only through official APIs (Health Connect / HealthKit glucose, vendor cloud APIs); AWAITING HARDWARE VERIFICATION |
| Medication list + reminders | None | large | `medications` and `medicationLogs` models, reminder category, taken / skipped log; never change or suggest doses |
| Reminders engine | Done for water, meals, workout, sleep, weigh-in, planner, summary (device-local, quiet hours, actions) | small | Add medication and glucose-check categories |
| AI safety | `functions/src/ai/safety.ts` refuses medication / insulin advice | none | Extend tests when glucose features land |

## Phase 7 - Nutrition DB, scanner, meal plans, planning engine

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Food DB (USDA subset, Open Food Facts, curated Indian dishes) | Search function, curated 54 + regional dishes with katori / roti / bowl / glass units, `source` on each food | small | Coverage review by a nutritionist; more regional dishes per state; admin bulk import |
| Indian household measures | Present in curated / dishes data and `src/domain/quantity.ts` | small | Verify gram weights with a nutritionist; consistent units across all foods |
| AI photo scan | Function + UI, Premium, ranges, confirm before save | small | Live accuracy test set; QA sign-off |
| Barcode | Done (FitMe DB then Open Food Facts) | small | Add daily rate limit on `lookupBarcode` |
| Micronutrients | Premium-gated by rules | none | - |
| AI meal plans | `aiGenerate` mealPlan draft, no calorie numbers, add to planner | small | Live test with Pro user; nutritionist review of prompts |
| Personalised planning engine (rules-based, not only AI) | Targets calculator + AI drafts only | medium | Deterministic plan builder from targets, diet type, allergies, budget, region; uses DB foods with real nutrients |

## Phase 8 - Languages, user journey, offboarding / DPDP, responsive

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| English | Complete (1349 app keys) | none | - |
| Telugu, Hindi, Tamil | 1025-1034 of 1349 keys (about 76%); rest falls back to English | medium | Fill missing keys, native-speaker review |
| Kannada, Malayalam | Not present (no locale files, no Noto Sans Kannada / Malayalam fonts) | medium | Add locales, fonts, language picker entries, overflow checks |
| Admin and website languages | English only | medium | Decide if needed |
| User journey (onboarding to daily use) | Onboarding, primers, home cards, reminders primer | small | Guest-first journey once anonymous auth lands; account upgrade prompts |
| Offboarding (export + delete) | Export and delete work, tested | medium | Delete also `access`, `grants`, `userStatus`, `wearableLinks` (+ remote Open Wearables user), testimonials + their Storage files + public copies, `contactMessages`, `diagnostics`, `aiUsage`, `couponRedemptions`; process `deletion_requests` from the public page |
| DPDP (India) consent and notices | `settings/consents` doc, privacy page | medium | Versioned consent records, purpose list, withdrawal flow, grievance officer contact, retention schedule, guest data retention |
| Clear local data on sign-out | Firestore IndexedDB cache is kept | small | `clearIndexedDbPersistence` after sign-out on shared devices |
| Responsive layouts | Layout guard test, e2e at 5 widths in 3 browsers | none | Keep running |

## Phase 9 - Admin RBAC

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Super admin | `superAdmin` | none | - |
| Admin, finance, content, support (+ legacy moderator) | Present, server-checked, logged | none | - |
| Nutritionist role | None | small | Role with foods, food suggestions, meal-plan content sections |
| Coach role | None | medium | Role with exercise / yoga content; later assigned-member view (needs consent model) |
| Operations role | None | small | Role for releases, notifications, support, settings |
| Website contact messages and deletion requests in admin | Not shown anywhere | small | Add both to Admin > Support with status workflow |
| Release config writes | `app_config` written directly by client (not in `adminLogs`) | small | Move to `adminAction` so it is logged |

## Phase 10 - QA, QC, performance, release readiness

| Capability | What exists now | Gap | What must be built |
|---|---|---|---|
| Automated tests | 215 app unit, 88 functions, 61 rules, 30 integration, web e2e in 3 browsers, Android emulator runs | small | Tests for every new phase; coverage report (package installed, not used) |
| Real-device testing | None recorded (all Android runs on emulators) | large | Test matrix on real phones (low-end Android 10, mid Android 13/14, Samsung with Health Connect) |
| Function capacity | `maxInstances: 2` and `cpu: gcf_gen1` for every callable (one request at a time) | medium | Raise limits per function after quota request; load test |
| Admin overview cost | Lists up to 20,000 Auth users and all verified payments on each open | small | Pre-computed counters |
| Release process | Default branch is `ccr-e653337b-g4rwtg`; `main` 42 commits behind; only tag `v2.0.0`; package.json version 0.0.0; web shows git SHA not 2.1.0; iOS 1.0 (1) | medium | One release branch policy, tags per release, single version source used by web, Android and iOS |
| Store builds | APK only; self-updater with `REQUEST_INSTALL_PACKAGES` | medium | AAB for Google Play, remove self-update in the Play flavour; Play Billing or approved alternative billing |
| iOS | Project only | large | Apple account, certificates, `GoogleService-Info.plist`, microphone and speech usage texts, TestFlight |
| Progress tracking doc | `docs/FITME_PROGRESS.md` does not exist (MASTER RULES require it) | small | Create and keep updated |
