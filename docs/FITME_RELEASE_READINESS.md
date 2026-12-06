# FitMe release readiness

Updated 6 December 2026 (version 2.10.x). Status labels follow `CLAUDE.md`. This page says what can ship today, what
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
| Steps, Health Connect, watches | Web steps screen QC PASSED (live) | AWAITING HARDWARE VERIFICATION | AWAITING HARDWARE VERIFICATION | Never shows invented values |
| Blood sugar, medicines, reminders | QC PASSED (live) | AWAITING HARDWARE VERIFICATION (reminders after a reboot) | NOT STARTED | No dosing advice; urgent-care guidance for dangerous readings |
| Meal plans, fitness plans, planner | QC PASSED (live) | BUILD VERIFIED | NOT STARTED | Nutritionist review NOT STARTED |
| Export (JSON, CSV) and delete account | Works live without functions; fast since 2.10.1 (see below) | QC PASSED (live 2.10.1) | NOT STARTED | |
| Languages (12) | QC PASSED for layout (300 views) | | | Translations other than English need native review |
| Food photo scan, server barcode lookup | BLOCKED (billing) | BLOCKED (billing) | | Code ready and unit tested |
| AI coach (Jai and Jaya) | BLOCKED (billing) | BLOCKED (billing) | | |
| Payments (Cashfree, Play, App Store) | BLOCKED (billing, and paid plans not on sale) | BLOCKED | | |
| Admin panel | Screens load; actions BLOCKED (billing) | | | Phase 9 next |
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

## Before a public launch

1. Fix billing on fit-me1 (owner). Then deploy functions, set the secrets, test scan, barcode, AI, export, delete.
2. Turn on App Check (Play Integrity, App Attest, reCAPTCHA Enterprise) and test it on real devices.
3. Test on real Android phones and an iPhone: steps, Health Connect / HealthKit, watches, reminders after a reboot.
4. Native-speaker review of every translation, especially medical words.
5. Nutritionist review of the food database and meal plans; clinician review of the diabetes and medicine screens.
6. Phase 9 (admin roles) and Phase 10 (full QA, performance, store listings).
