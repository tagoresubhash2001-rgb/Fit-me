# FitMe progress tracker (master prompt Phases 0-10)

Read this first in every session. Prompt: `docs/FITME_MASTER_PROMPT.md`. Rules: `CLAUDE.md` (MASTER RULES at the end).
Status labels: NOT STARTED, DISCOVERED, IN PROGRESS, IMPLEMENTED, BUILD VERIFIED, INTEGRATION VERIFIED,
DEVICE VERIFIED, QA PASSED, QC PASSED, RELEASE READY, BLOCKED.

## Resume point

- **Product review (23 Dec 2026): released as 2.14.0 at the owner's request (push, pull request, website and Android app). INTEGRATION VERIFIED on emulators before release.** Branch
  `feature/product-review` from 2.13.0 (`df8f041`). New: language screen before sign-in, notification centre, FitMe Points (server ledger),
  dual calorie ring, profile completeness, Your data card, Android Back button, product events, 1,800+ translated texts.
  Start with `FITME_IMPLEMENTATION_SUMMARY.md`, `FITME_BUG_AND_DEFECT_REGISTER.md` and the release order in `FITME_RELEASE_READINESS.md`.
  Still open from before: the production food seed (backup and trial run first; needs the owner's GitHub "workflow" permission step).
  2.13.0 (master audit and repair) is merged and live since 21 Dec 2026.

- **Master audit and repair (21 Dec 2026): INTEGRATION VERIFIED on emulators, not pushed, not released.** Branch `feature/master-audit-repair` from
  2.12.11 (`19999a1`). Start with `FITME_ROOT_CAUSE_ANALYSIS.md`, `FITME_TEST_RESULTS.md` and the release order in `FITME_RELEASE_READINESS.md`.
  The owner must approve the push, the deploy and the food seed.

- Current state (6 Dec 2026): **all phases 0-10 merged and live on the web, version 2.12.0** (PR #17, d55040a).
  Live check 15/15 PASS. Everything left needs the owner: billing (Blockers), a real phone and watch
  (`FITME_DEVICE_TEST_REPORT.md`), store accounts and console forms (`FITME_RELEASE_READINESS.md`).
- Firebase checks and clean-ups run through `.github/workflows/firebase-ops.yml` (change `.github/ops/request.json`
  on a feature branch and push). This session has no Firebase login of its own.
- Deploy note: pushing `main` and the deploy branch at the same commit starts two deploy runs; the later one cancels
  the earlier (same concurrency group). Check that one "Deploy to Firebase" run for the commit finished.
- **Billing is off on fit-me1 (5 Dec 2026; on 6 Dec Google reports the linked account as "delinquent")**: Cloud Functions do not run and cannot be deployed, and the Android
  release cannot read its signing key. Hosting, Firestore rules and Auth settings still deploy. See Blockers.
- Branch flow: work on `feature/<phase>` from the latest `main` -> PR into `main` -> merge -> tag -> fast-forward the
  deploy branch `ccr-e653337b-g4rwtg` to `main` (its push runs the Firebase deploy to fit-me1 and, when
  `android/app/build.gradle` changes, the Android release workflow: signed APK, emulator tests API 34 + 29, publish).

## Checklist

| Phase | Theme | Status | Version | Evidence |
|---|---|---|---|---|
| 0 | Audit + guest sign-in + Google hidden | QC PASSED (web live); Android build BLOCKED (billing) | 2.2.0 | PR #5 merged, live 2.2.0 (3ff312c) |
| 0b | Quick fixes from the audit | QC PASSED (web live); functions + Android BLOCKED (billing) | 2.2.1 | PR #6 merged, live 2.2.1 |
| 1 | Data model, rules, App Check | QC PASSED (web live); functions + Android BLOCKED (billing) | 2.3.0 | PR #7 merged (3e8a914), live 2.3.0 |
| 2 | Timer engine + walking, running, cycling | INTEGRATION VERIFIED; merged (PR #8); Android BLOCKED (billing) | 2.4.0 | see below |
| 3 | Exercise library | INTEGRATION VERIFIED; merged (PR #9); staff editor needs functions (BLOCKED, billing) | 2.5.0 | see below |
| 4 | Yoga | INTEGRATION VERIFIED; merged (PR #10) | 2.6.0 | see below |
| 5 | Steps, Health Connect, wearables, health dashboard | QC PASSED (web live 2.7.0); merged (PR #11); every device path AWAITING HARDWARE VERIFICATION; cloud wearables BLOCKED | 2.7.0 | see below |
| 6 | Diabetes, medication, reminders | INTEGRATION VERIFIED on web; merged (PR #12); CGM and reboot AWAITING HARDWARE VERIFICATION; Dexcom/Libre BLOCKED | 2.8.0 | see below |
| 7 | Nutrition, scanner, meal plans, planning engine | INTEGRATION VERIFIED on web (branch); live scan BLOCKED (billing); nutritionist review NOT STARTED | 2.9.0 | see below |
| 8 | Languages, journey, offboarding, responsive | QC PASSED (web live 2.10.0; live 2.10.1 14/14 including export / delete); guestCleanup deploy BLOCKED (billing); translations need native review | 2.10.0, 2.10.1 | PR #14 merged (b58f98a); see below |
| 9 | Admin RBAC | INTEGRATION VERIFIED (emulator, all roles, 3 browser engines); merged (PR #16); live care actions BLOCKED (billing) | 2.11.0 | see below, `FITME_ADMIN_RBAC.md` |
| 10 | QA/QC, performance, release readiness | QC PASSED on the web (live 2.12.0 15/15); phone checks AWAITING HARDWARE VERIFICATION; server checks BLOCKED (billing) | 2.12.0 | PR #17 merged (d55040a); see below |

## Phase 0 details

| Item | Status | Evidence |
|---|---|---|
| Master rules in `CLAUDE.md`, prompt saved | IMPLEMENTED | commit "Docs: add owner master rules", `docs/FITME_MASTER_PROMPT.md` |
| Audit docs (master audit, inventory, architecture, gap analysis, roadmap, security audit, this tracker) | IMPLEMENTED | `docs/FITME_*.md` |
| Store / order module | DISCOVERED: none exists (Store tab is "Coming soon" + waitlist). No shipping module will be built. | `FITME_FEATURE_INVENTORY.md` section 1 |
| Google sign-in root cause | DISCOVERED (web: auth domain differs from app domain, redirect flow breaks with storage partitioning; Android: unregistered signing keys). Fix needs console steps; not finalized, as asked. | `FITME_AUTH_MIGRATION.md` section 2 |
| Google hidden behind a switch (code kept) | INTEGRATION VERIFIED | `SignInScreen.test.tsx`, `e2e/guest-auth.cjs` |
| Guest entry (Anonymous Auth), persistent | INTEGRATION VERIFIED (emulator) | `e2e/guest-auth.cjs` 6 of 6 |
| Onboarding: welcome, optional email, consent, skippable profile | INTEGRATION VERIFIED (emulator) | same |
| Friendly errors | INTEGRATION VERIFIED | `authErrorKey`, SignInScreen test 3 |
| Rules: guest A cannot read guest B | INTEGRATION VERIFIED | 65 of 65 rules tests |
| Existing logins unaffected | INTEGRATION VERIFIED (email path in `e2e/web-app.cjs`, `features-21.cjs` 9 of 9) | |
| Anonymous Auth on in fit-me1 | INTEGRATION VERIFIED (live) | Deploy job "Auth settings": "Anonymous (guest) sign-in: switched ON now" (5 Dec 2026, 03:5x UTC) |
| Release 2.2.0 | QC PASSED on the web; Android BLOCKED | see "Release 2.2.0 evidence" |

### Release 2.2.0 evidence (5 Dec 2026)

- PR #5 merged into `main` (merge commit `3ff312c`) after all checks passed: lint, unit tests, functions, rules
  emulator tests, web e2e on Chromium, Firefox and WebKit, PR preview deploy with render check.
- Deploy branch `ccr-e653337b-g4rwtg` fast-forwarded to `main`.
- Firestore rules and indexes, Storage rules: deployed. Auth settings: Anonymous sign-in switched on.
- Hosting: deployed; the post-deploy render check failed once ("Failed to fetch dynamically imported module", a
  short CDN delay right after publishing) and passed on two re-runs a minute later. The check now retries once (2.2.1).
- Live checks on https://fit-me1.web.app: Settings shows **Version 2.2.0 (3ff312c)**; sign-in screen shows
  "Get started" and no Google button; guest flow 6 of 6 on the live site (`e2e/guest-auth.cjs` against production:
  welcome, optional email, consent, skip profile, reload keeps the guest, Settings, sign-out warning). One test guest
  profile was created in production by this check.
- Console errors live: only the Cloud Functions calls (`getAccess`), which fail because billing is off (below).
- Cloud Functions deploy and "Function image clean-up policy": fail with "This API method requires billing to be
  enabled". Live functions answer HTTP 500. BLOCKED (owner).
- Android release 2.2.0: "Build and sign APK" stopped at reading the upload key from Secret Manager (needs billing).
  BLOCKED (owner).
- Git tag `v2.2.0`: BLOCKED. This session's GitHub access does not allow creating tags (push and API both refused).
  The merge commit `3ff312c` is the 2.2.0 release; the owner can add the tag on GitHub > Releases > Draft a new
  release > tag `v2.2.0` on `main`.
- Users by sign-in method (counts only, from the Auth report): 22 users: 13 Google, 9 email. While Google is hidden,
  signed-out Google users cannot sign back in (signed-in users stay signed in). See open decision 2.

Local checks before the PR (5 Dec 2026): lint clean; app unit tests 219 of 219; rules 65 of 65; functions typecheck;
e2e on the Emulator Suite: guest-auth 6 of 6, features-21 9 of 9.

## Phase 0b details (2.2.1)

| Item | Status | Evidence |
|---|---|---|
| M1 Website contact messages in Admin > Support > Website | IMPLEMENTED | `support.website`, `support.websiteStatus` (logged), `SupportPage.tsx` |
| M2 Deletion requests listed for staff (with matching account) | IMPLEMENTED | `support.deletions`, `support.deletionStatus` (logged). Processing: Phase 8 |
| S9 Barcode lookups limited to 200 per account per day | IMPLEMENTED | `functions/src/foods/barcode.ts`, friendly message `barcode.errors.limit` |
| S7 Sign-out deletes the device's offline copy of the user's data | INTEGRATION VERIFIED (emulator) | `e2e/web-app.cjs` checks the clear mark is gone after sign-out (Chromium, 5 sizes) |
| D3 Server-rejected saves show a message | INTEGRATION VERIFIED | `src/data/__tests__/writeFailed.test.ts` |
| S6 Android `allowBackup=false` | IMPLEMENTED | `AndroidManifest.xml`; device check BLOCKED with the Android build (billing) |
| Render check retries once on the live URL | IMPLEMENTED | `e2e/render-check.cjs` |

Local checks (5 Dec 2026): lint clean, unit tests 220 of 220, functions typecheck, e2e on the Emulator Suite:
web-app 5 sizes, guest-auth 6 of 6, features-21 9 of 9.

## Phase 1 details (2.3.0, released 5 Dec 2026)

| Item | Status | Evidence |
|---|---|---|
| Data model document | IMPLEMENTED | `docs/FITME_DATA_MODEL.md` |
| Value labels: Measured / Device-derived / Estimated / Manual entry | IMPLEMENTED | `src/domain/provenance.ts` (test), `ProvenanceTag` on weight, sleep, steps, water, heart rate, workouts |
| S2 Plan rules use a server-only country (`accountCountry`), staff can change it (logged) | IMPLEMENTED | `functions/src/lib/policyStore.ts`, `users.country` action, rules test |
| S3 Guests share an AI pool per network address (hashed), 300 per day | IMPLEMENTED | `consumeGuestAi()`, `functions/test/phase1.test.ts` |
| S1 App Check monitor mode: native plugin started, calls counted per platform | IMPLEMENTED | `callable.ts` `noteAppCheck`, `metrics/appCheck_{day}` |
| App Check registration (web reCAPTCHA Enterprise key, Android Play Integrity) | IMPLEMENTED (deploy job) | `functions/src/scripts/appcheck-setup.ts`; result pending a deploy (needs billing for reCAPTCHA Enterprise) |
| Rules tests for new server-only collections | INTEGRATION VERIFIED | 66 of 66 rules tests |

### Release 2.3.0 evidence (5 Dec 2026)

- PR #7: all checks green (lint, unit, build, emulator rules tests, web e2e on Chromium, Firefox and WebKit). Merged as 3e8a914.
- Deploy: Hosting, Firestore rules and indexes, Auth and App Check settings jobs succeeded. Cloud Functions,
  function image clean-up and the Android signed build FAILED because billing is off (expected, see Blockers).
- Live: https://fit-me1.web.app/app/ Settings shows "Version 2.3.0 (3e8a914)". Browser console: only errors from Cloud
  Functions (getAccess answers 503, searchFoods 500) caused by the billing blocker.
- Found during 2.2.1 CI: on Firefox the app could wait forever after sign-out while the browser deleted the offline
  cache. Fixed in 2.4.0 (wait at most 3 s, finish in the background).
- "App Hosting - Rollout (fitmebackend)" check fails on every commit since before Phase 0. It is a separate Firebase App
  Hosting backend connected to the GitHub repo in the console; FitMe uses Firebase Hosting, so it is not part of the
  release. Owner can disconnect it (Firebase console > App Hosting > fitmebackend > Settings > Delete backend) to remove the red check.

## Phase 2 details (2.4.0)

| Item | Status | Evidence |
|---|---|---|
| Timer engine from timestamps (stopwatch, countdown, intervals, sets), cues, presets | BUILD VERIFIED | `src/domain/timer.ts`, 11 unit tests |
| Timer screen: presets, custom, pause / resume / skip / set done, sounds, vibration, voice, live bar | INTEGRATION VERIFIED | `e2e/timer.cjs` 5 of 5 (emulator) |
| Running timer survives reload / app restart (device + owner-only `settings/activeTimer`) | INTEGRATION VERIFIED | e2e reload step; rules allow `activeTimer` for the owner only |
| Saved timer becomes a workout labelled Estimated | INTEGRATION VERIFIED | e2e history step |
| Unfinished walk / run / ride comes back after restart | INTEGRATION VERIFIED | e2e route step |
| Alerts while the phone is locked | AWAITING HARDWARE VERIFICATION | needs a real Android phone |

## Phase 3 details (2.5.0)

| Item | Status | Evidence |
|---|---|---|
| Catalogue: MET value for every exercise (Compendium; "similar" where estimated), other names, Indian traditional (dand, baithak, mudgar, gada) and sports (kabaddi, kho-kho, cricket, badminton, football, ...) | BUILD VERIFIED | `functions/src/exercises/extra.ts`, `functions/test/exercises.test.ts` |
| Production update is add-only: new exercises created, new fields added, staff edits and existing data never changed or deleted | IMPLEMENTED | `functions/src/scripts/catalog-sync.ts` (deploy job step) |
| Search by English and regional names (e.g. "bethak") and Indian / sports filters | INTEGRATION VERIFIED | `e2e/exercises.cjs` |
| Calorie estimates use each exercise's own MET | BUILD VERIFIED | `estimateKcalByMet` test |
| Personal bests from the user's own workouts (heaviest, most reps, longest, estimated 1-rep max) + "new personal best" message | INTEGRATION VERIFIED | `src/domain/personalBests.ts` (4 tests), e2e 4 of 4 |
| Staff exercise editor (Admin > Content > Exercises): server-checked role, logged, hide instead of delete | BUILD VERIFIED | `exercises.save` action, schema tests; live check needs Cloud Functions (billing) |
| Exercise pictures / videos | NOT STARTED | Only licensed or own media allowed; none added yet (text instructions only) |

### Release 2.4.0 and 2.5.0 evidence (5 Dec 2026)

- PR #8 (2.4.0) and PR #9 (2.5.0): all checks green, merged (72471fe, 94c4d6e). The 2.4.0 deploy runs were cancelled
  by the 2.5.0 push (same queue), so 2.4.0 reached the website together with 2.5.0.
- Deploy 47479092177: Hosting, Firestore rules/indexes, Auth settings succeeded. Cloud Functions and the Android build
  FAILED (billing off, expected).
- Production exercise sync (add-only): before 102 exercises, library 117 -> created 15, new fields added to 102,
  staff-edited skipped 0, deleted 0.
- App Check registration: web reCAPTCHA key and Android Play Integrity BLOCKED (HTTP 403, needs billing / console);
  Cloud Functions stay in monitor mode.
- Live: Settings shows "Version 2.5.0 (94c4d6e)"; live search "bethak" finds Baithak, Sports filter shows Kabaddi; no
  page errors (screenshot `docs/screenshots/phase-3/live-sports.png`). Console errors only from Cloud Functions (billing).

## Phase 4 details (2.6.0)

| Item | Status | Evidence |
|---|---|---|
| Catalogue: 25 poses incl. all required asanas and the 12 Surya Namaskar positions, 4 breathing practices, 2 guided meditations; 14 sessions covering all 12 categories | BUILD VERIFIED | `src/domain/yoga.ts`, `docs/FITME_YOGA_CATALOGUE.md`, 10 unit tests |
| Safety: private safety check, no caution / advanced sessions suggested to beginners or flagged users, warning to accept before advanced practice, no breath retention | INTEGRATION VERIFIED | `e2e/yoga.cjs`, rules test (owner-only `settings/yogaSafety`) |
| Guided player on the timer engine (`sequence` mode): pose, side, breathing, next pose, voice guidance, survives reload | INTEGRATION VERIFIED | `e2e/yoga.cjs` reload step; timer `sequence` unit test |
| Custom routine builder (`yogaRoutines`, owner-only) and yoga history (Estimated calories) | INTEGRATION VERIFIED | e2e 6 of 6; rules tests 67 of 67 |
| Bug found and fixed: screen crashed for a moment after saving a session | IMPLEMENTED | `YogaPlayer` guard; e2e save step |
| Telugu / local names, pictures and videos, review by a certified teacher | NOT STARTED | Only verified names and licensed media allowed |
| Voice guidance in Indian languages | AWAITING HARDWARE VERIFICATION | Depends on the phone's text-to-speech voices |

## Phase 5 details (2.7.0)

| Item | Status | Evidence |
|---|---|---|
| Steps: one source per day by priority (health app > cloud > phone > manual), never summed | INTEGRATION VERIFIED | `src/domain/steps.ts` `pickDaily`/`dailySteps`, `heart.test.ts`, `e2e/health.cjs` |
| Step trends: average, total, best day, days at goal, goal streak; distance (device or Estimated); active time; today by hour | INTEGRATION VERIFIED (web); hourly and device distance AWAITING HARDWARE VERIFICATION | `StepTrends.tsx`, screenshot `docs/screenshots/phase-5/web-steps.png` |
| Manual entries labelled "Manual entry" | INTEGRATION VERIFIED | `e2e/health.cjs` step 1 |
| Walk reminder (off by default, skipped once goal met); bedtime reminder already existed | INTEGRATION VERIFIED | `reminders.test.ts`, `e2e/health.cjs` step 4 |
| Health sync: + breathing rate, body fat; iOS exercise minutes and wrist temperature; hourly steps; sync history | IMPLEMENTED; AWAITING HARDWARE VERIFICATION | `src/data/healthSync.ts` |
| Android manifest: READ_RESPIRATORY_RATE, READ_BODY_FAT; rationale opens the privacy policy | IMPLEMENTED; AWAITING HARDWARE VERIFICATION | `AndroidManifest.xml`, `MainActivity.java` |
| Wearable adapter interface (health platform, phone sensor) + `syncAll` | IMPLEMENTED | `src/data/wearables/index.ts` |
| Capability matrix for 12 brands, credentials list | IMPLEMENTED | `docs/FITME_WEARABLE_INTEGRATION.md` |
| "Which watches work with FitMe" list (all "Awaiting hardware check") | INTEGRATION VERIFIED | `SupportedWatches.tsx`, `e2e/health.cjs` step 3 |
| Heart: HRV vs. your usual (no stress score) + breathing link, estimated zones | IMPLEMENTED; unit tested | `HeartRateCard.tsx`, `src/domain/heart.ts` |
| Body and recovery card: "Not available from your device" when missing, labelled source otherwise | INTEGRATION VERIFIED (web, no device) | `e2e/health.cjs` step 2, `web-metrics.png` |
| Live "current" heart rate, Wear OS app, BLE straps | NOT STARTED (no live source; stated in `FITME_HEALTH_TRACKING.md`) | |
| Cloud wearables (Garmin, Fitbit, WHOOP, Oura ...) | BLOCKED: vendor credentials + Firebase billing | `FITME_WEARABLE_INTEGRATION.md` section 2 |
| Apple HealthKit | BLOCKED: no iOS build (needs Mac + Apple Developer account) | `FITME_DEVICE_TEST_REPORT.md` |
| Checks | lint clean, 257 unit tests pass, build OK, `e2e/health.cjs` 4/4 locally (chromium) | |

## Phase 6 details (2.8.0)

| Item | Status | Evidence |
|---|---|---|
| Glucose: manual entry in mg/dL or mmol/L, context, date, time, notes; edit, delete with undo | INTEGRATION VERIFIED | `GlucoseScreen.tsx`, `e2e/care.cjs` |
| Glucose: history with source labels, 7/30/90-day chart and summary (no zero-filled days) | INTEGRATION VERIFIED | `src/domain/glucose.ts`, unit tests |
| Personal targets per context; "No target" when not set (FitMe never decides what is high) | INTEGRATION VERIFIED | `e2e/care.cjs` |
| Urgent guidance (< 54 or >= 300 mg/dL) with the country's emergency number, no dose words | INTEGRATION VERIFIED | `e2e/care.cjs` |
| CSV and PDF export (share sheet on phone, download on web) | INTEGRATION VERIFIED (web); phone share AWAITING HARDWARE VERIFICATION | `e2e/care.cjs` |
| Glucose from Health Connect / Apple Health (meter or CGM app), labelled Device-derived | IMPLEMENTED; AWAITING HARDWARE VERIFICATION | `src/data/healthSync.ts`, `READ_BLOOD_GLUCOSE` |
| Dexcom / Abbott Libre direct | BLOCKED (Dexcom partner credentials; Abbott has no open API) | `FITME_DIABETES_MODULE.md` |
| Medicines: fields, schedule, Taken / Skipped / Snoozed / Missed, history, undo restores stock | INTEGRATION VERIFIED | `MedicinesScreen.tsx`, `src/domain/medication.ts`, `e2e/care.cjs` |
| Adherence (7 days, month), refill warning, monthly PDF report; never changes a dose | INTEGRATION VERIFIED | unit tests, `e2e/care.cjs` |
| Reminders: one fixed id per dose (no duplicates), snooze, refill, medicines ring in quiet hours; yoga and glucose categories | IMPLEMENTED; unit tested | `reminders.test.ts` |
| Reminders survive restart (rescheduled on open) and reboot (plugin boot receiver) | IMPLEMENTED; reboot AWAITING HARDWARE VERIFICATION | `FITME_MEDICATION_MODULE.md` |
| Firestore rules: glucoseLogs, medications, medicationDoses owner-only with shape checks | INTEGRATION VERIFIED | rules tests 68/68 (emulator) |
| Checks | lint clean, 272 unit tests pass, build OK, `e2e/care.cjs` 6/6 locally (chromium) | |

## Phase 7 details (2.9.0)

| Item | Status | Evidence |
|---|---|---|
| Food database: IFCT 2017, USDA, Open Food Facts, 294 FitMe recipes computed from ingredients, household units, names in en/te/hi/ta, source per food | IMPLEMENTED (from earlier releases); nutritionist review NOT STARTED | `FITME_NUTRITION_SYSTEM.md` section A |
| Diet, allergen, budget, jain and meal-type tags from each recipe's ingredients | IMPLEMENTED; unit tested; written to `foods` on the next catalogue seed (BLOCKED: seeding needs admin credentials) | `functions/src/foods/planTags.ts`, `functions/test/planTags.test.ts` |
| Food scanner: camera / gallery -> function (key server-side) -> items with ranges and confidence -> user confirms -> diary | IMPLEMENTED; low-confidence "please check" note and timeout message added; live BLOCKED (Cloud Functions need billing) | `ScanFood.tsx`, `FITME_NUTRITION_SYSTEM.md` section B |
| Meal plans: diet, allergies, restrictions, cuisines, budget, ingredients at home, blood-sugar option; calories and protein near target; edit (servings, swap), save, log a meal, add to planner; dietitian disclaimer | INTEGRATION VERIFIED | `src/domain/mealPlan.ts`, `plans-engine.test.ts`, `e2e/plans.cjs` |
| Fitness plan engine: 8 goals, 1 or 4 weeks, chosen days, minutes; health limits and age / level filters before showing; clinician note first and never overridden; diabetes after-meal walks; edit, save, add to planner; Start opens the timer or yoga session | INTEGRATION VERIFIED | `src/domain/fitnessPlan.ts`, `plans-engine.test.ts`, `e2e/plans.cjs` |
| Firestore rules: mealPlans, fitnessPlans owner-only with bounded days | INTEGRATION VERIFIED | rules tests 69/69 (emulator) |
| Checks | lint clean, 287 unit tests + 102 functions tests pass, rules 69/69, build OK, `e2e/plans.cjs` 5/5 locally (chromium) | |

## Phase 8 details (2.10.0)

| Item | Status | Evidence |
|---|---|---|
| User journey A to Z (first launch, onboarding, permissions with reasons, personalisation, daily use, reminders, offboarding, languages) | IMPLEMENTED (doc) | `FITME_USER_JOURNEY.md` |
| Kannada and Malayalam added (home, settings, buttons, messages, goals, diet, errors; 11 % of app text); Telugu, Hindi, Tamil up to 54 %; Noto Sans Kannada / Malayalam fonts; coach language | IMPLEMENTED; machine translation, native review NOT STARTED | `src/locales/kn.json`, `ml.json` (`_meta`) |
| Export without functions: JSON (same shape as the server) and CSV (one row per field) | INTEGRATION VERIFIED | `src/data/offboarding.ts`, `e2e/offboarding.cjs` 4/4 (chromium; firefox and webkit in CI) |
| Delete account without functions: every owner-only document, own files, then the profile and the sign-in account | INTEGRATION VERIFIED (emulator) | same; checked through the Firestore emulator |
| "Leaving FitMe" checklist (export, devices, permissions, store subscription, delete) and guest notice (6 months) | INTEGRATION VERIFIED | `SettingsScreen.tsx`, `e2e/offboarding.cjs` |
| Guest clean-up job: guests unused for 180 days (minimum 90), never staff, paid or signed-in accounts; max 200 a day; report-only until `appConfig/guestCleanup.enabled` | IMPLEMENTED; unit tested (5 tests); deploy BLOCKED (billing) | `functions/src/account/guestCleanup.ts` |
| Storage rules: no new food photo uploads (scanner keeps no photos), no SVG in admin media | INTEGRATION VERIFIED | rules tests 69/69 (emulator) |
| Screen size and language check: 12 screens x 5 languages (en, te, kn, ml, ar) x 5 sizes (320, 390, 390 at 130 % text, 768, 1280) = 300 views | QC PASSED for overflow: no sideways scrolling, no clipped text, no broken images, no page errors | `e2e/responsive-journey.cjs`, screenshots in `docs/screenshots/phase-8/` |
| Fixes from that check: settings export buttons and health tabs at 320 px; bottom bar under 360 px; planner day buttons now have a 40 x 40 px tap area (they were 21 x 19) with the same look | QC PASSED (rerun: planner buttons no longer listed) | `Shell.tsx`, `Tabs.tsx`, `PlannerScreen.tsx` |
| Known, not fixed: standard 36 px buttons are under the 40 px tap target the check uses (about 200 places). Changing them is a design change, so it is left for the owner. About 1 in 60 views did not finish loading in 20 s in the local dev server (a different screen each run); not seen on the built site. | Reported | `e2e/responsive-journey.cjs` output |
| Firebase audit and clean-up (8 robot test accounts deleted after backup, 10 preview channels deleted, live keeps 5 releases; old APKs BLOCKED by billing) | Done; see the two docs | `FITME_FIREBASE_STATUS.md`, `FITME_STORAGE_CLEANUP.md` |
| Checks | lint clean; 292 unit tests and 107 functions tests pass; rules 69/69; CI chromium, firefox, webkit pass | PR #14 |
| Live check 2.10.0 (new guest, 390 px) | 12 of 14 PASS. Export took about 100 s and delete did not finish in 60 s (reads one after another over a slow network). | `FITME_RELEASE_READINESS.md` |
| 2.10.1: export reads in parallel, deletes in batches of 400; unsigned Android debug APK built in CI | QC PASSED (emulator e2e 4/4; live 2.10.1 check 14/14 PASS on 6 Dec 2026, export and delete included) | `src/data/offboarding.ts`, `.github/workflows/ci.yml` job `android-debug` |

## Phase 9 details (2.11.0)

| Item | Status | Evidence |
|---|---|---|
| Audit of the existing admin panel (one panel, `/admin`; roles in custom claims set only by a Super Admin; section matrix shared by app and server; immutable admin log) | DISCOVERED | `FITME_ADMIN_RBAC.md` |
| New roles: nutritionist and fitness coach, with only a "My clients" section (no business data) | INTEGRATION VERIFIED | `src/domain/adminRoles.ts`, `careTeam.test.ts` |
| Care team: admin assigns, the user consents per role in Settings, data shown only with both, least-privilege record types, every view logged | INTEGRATION VERIFIED | `functions/src/admin/care.ts`, `CareTeamCard.tsx`, `ClientsPage.tsx`, `e2e/care-team.cjs` 9/9 |
| Notes: consultation, follow-up with date (done / open again), coaching, session | INTEGRATION VERIFIED | same |
| Care team access log for Super Admin / Admin | INTEGRATION VERIFIED | `LogsPage.tsx` |
| Security Rules for every role (allowed and denied) | INTEGRATION VERIFIED | rules tests 82/82 (emulator) |
| Care data in the server export and deleted with the account | IMPLEMENTED | `exportData.ts`, `deleteAccount.ts` |
| Support escalation and a separate issue tracker | NOT STARTED | `FITME_ADMIN_RBAC.md` |
| Operations / shipping | NOT STARTED on purpose: no store or order module exists (Store is "Coming soon") | `FITME_ADMIN_RBAC.md` |
| Live use of care actions | BLOCKED (Cloud Functions need billing) | |
| Fix found by Phase 10 QC: a walk now saves its moving time every 10 s, so closing the app while standing still no longer loses minutes | INTEGRATION VERIFIED | `RouteTracker.tsx`, `e2e/qc-walks.cjs` 5/5 (20 min walk with pause and reopen, 30 min with another tab in front) |

## Phase 10 details (2.12.0)

| Item | Status | Evidence |
|---|---|---|
| QA test plan: every layer and feature, where the test is, when it runs | IMPLEMENTED (doc) | `FITME_QA_TEST_PLAN.md` |
| QC run of the 18 required checks | Web checks INTEGRATION VERIFIED or QC PASSED; phone checks AWAITING HARDWARE VERIFICATION; food scan AI BLOCKED (billing) | `FITME_QC_REPORT.md` |
| New QC tests: 20 and 30 min walks with pause, reopen and a tab in front (`qc-walks.cjs`); gallery photo honesty (`qc-scan.cjs`) | INTEGRATION VERIFIED (walks in 3 engines on CI; scan locally, in CI from 2.12.0) | CI run for PR #16 |
| Bug found: walk time lost if the app closed while standing still | Fixed in 2.11.0 | `RouteTracker.tsx` |
| Bug found: server account delete left support messages, stories, diagnostics, AI usage, access, grants and private story photos | IMPLEMENTED (2.12.0), unit tested; live BLOCKED (billing) | `deleteAccount.ts`, `functions/test/deletion.test.ts` |
| Phone checklist for the owner (12 steps) | IMPLEMENTED (doc) | `FITME_DEVICE_TEST_REPORT.md` |
| Performance: Lighthouse before (live 2.10.1), bundle sizes, code splitting, caching, offline | IMPLEMENTED (doc); one experiment measured and not kept | `FITME_PERFORMANCE_REPORT.md` |
| Security final check: rules, roles, consent, logs, secrets scan, rate limits, export, deletion, App Check | QA PASSED for the code; App Check and live server checks BLOCKED (billing) | `FITME_SECURITY_AUDIT.md` section 6 |
| Release readiness with Google Play and App Store checklists | IMPLEMENTED (doc) | `FITME_RELEASE_READINESS.md` |
| Release 2.11.0 and 2.12.0: hosting, Firestore rules and indexes deployed; live checks 15/15 each; Lighthouse after = before (no speed changes); Android debug build passes in CI; functions deploy and signed Android BLOCKED (billing); tags refused by the proxy | QC PASSED (web) | PR #16, PR #17 |

## Open decisions for the owner (work continues with the default)

- Rules-based meal and fitness plans (not AI) are open to every plan; only "Add to planner" follows the planner's plan gate. Change in Admin if they should be Pro.

1. Guests and the free Welcome Unlock / trial (default: same as today, plus AI limits in Phase 1).
2. Re-enable Google sign-in after the console fixes (default: hidden).
3. Delete inactive guests after 180 days (default: yes; built in Phase 8, report-only until an admin turns it on).
5. Who can be a nutritionist or coach (qualifications to check before giving the role) and whether they may write plans into a user's account (today: notes only). Default: notes only.
4. Standard buttons are 36 px tall; the accessibility target used by the check is 40 px. Default: keep the approved design.

## Blockers (need the owner)

| Blocker | Why | What to do |
|---|---|---|
| Google sign-in on the website | Needs the app's own domain as auth domain and a redirect URI on the Google OAuth client | Google Cloud console steps in `FITME_AUTH_MIGRATION.md` section 2 (can be done together later) |
| Google sign-in from Google Play installs | Play's app signing key fingerprint must be added | Play Console > App integrity, once the app is on Play |
| Cashfree test payment, Phone OTP test number, Token Creator role | Carried over from 2.1 | `docs/TEST-RESULTS-2.1.md` |
| **Billing switched off on fit-me1** (found 5 Dec 2026; 6 Dec: billing account "delinquent", Secret Manager and Storage copies also refused) | Google Cloud answers "This API method requires billing to be enabled". All Cloud Functions answer with an error (food search, AI, plans, admin), functions cannot be deployed, the Android release cannot read its signing key, reCAPTCHA Enterprise cannot be set up. | Open https://console.cloud.google.com/billing/linkedaccount?project=fit-me1 and link an active billing account (or fix the payment method). Tell Claude when done; the next deploy re-deploys everything. |
| Old feature branches on GitHub | This session cannot delete branches (refused by the proxy). Phase 0-7 branches are fully merged and safe to delete. `release/fitme-v2.0.1` has one unmerged commit (Windows script quoting, small landing/terms tweaks) and is kept. | GitHub > Branches > delete the merged `feature/...` branches |
| Release tags on GitHub | This session cannot create git tags | GitHub > Releases > Draft a new release > choose tag `v2.2.0` (create on `main`) > Publish. Same for later versions (listed in this file). |
