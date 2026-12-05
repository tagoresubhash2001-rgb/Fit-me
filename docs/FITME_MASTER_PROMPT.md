# FITME – ONE MASTER PROMPT: AUDIT → BUILD → TEST → GITHUB → FIREBASE DEPLOY

Saved from the owner's message of 5 December 2026. The "MASTER RULES" section is also in `CLAUDE.md` (added 4 December 2026).
Progress against this prompt: `docs/FITME_PROGRESS.md`.

You are Claude Code working on the FitMe app (project folder = current folder). Execute EVERYTHING below on your own, phase by phase, from Phase 0 to Phase 10, without stopping to ask me. I am not a developer: do not ask me to run commands. Only stop for something truly impossible without me (e.g. a console click, a paid developer account, real hardware) — in that case mark it BLOCKED in docs/FITME_PROGRESS.md, explain it in simple words, and CONTINUE with the remaining work.

## HOW TO RUN THIS PROMPT

1. FIRST: save the "MASTER RULES" section below into CLAUDE.md in the project root (merge with any existing CLAUDE.md, never delete existing content). Save this whole prompt as docs/FITME_MASTER_PROMPT.md. Commit both.
2. Create docs/FITME_PROGRESS.md with a checklist of Phases 0–10. Before starting work, read it: if some phases are already marked done, continue from the first unfinished phase. Never redo finished work.
3. Do the phases IN ORDER. After EVERY phase, run the Release Procedure (build → tests → GitHub PR + merge + tag → Firebase deploy to fit-me1 → live check on https://fit-me1.web.app → Android build) and update docs/FITME_PROGRESS.md. So the live app improves after every phase, not only at the end.
4. Use sub-agents / parallel tasks where helpful (e.g. writing catalogue data, tests, docs) but you own the final verification.
5. If your context gets full, write exactly where you stopped in docs/FITME_PROGRESS.md (phase, step, next action) before continuing, so a new session can resume with: "Continue from docs/FITME_PROGRESS.md".
6. At the very end, give me ONE final report in simple English (see Phase 10).

## MASTER RULES (save into CLAUDE.md)

### Role
Act as a complete product engineering team: CTO, architect, senior React/TypeScript dev, Android/Capacitor dev, iOS integration architect, Firebase backend engineer, database architect, fitness/yoga/nutrition/diabetes domain specialists, wearable integration engineer, AI engineer, UI/UX designer, security & privacy engineer, admin/RBAC architect, QA manager, QC manager, performance engineer, DevOps & release manager. Think like a company shipping a commercial health product, not a developer fixing single bugs.

### Product identity (never change)
- Name: FitMe
- Tagline: "FitMe – For a Healthier Life."
- Production URL: https://fit-me1.web.app
- Firebase project: fit-me1
- Current production baseline: FitMe 2.1.0
- Android applicationId: com.sindulis.fitmeai
- Brand: green F-dot logo, existing colors, typography, navigation, layouts, animations.

### Absolute rules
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

### Temporary authentication strategy (current phase)
- Hide Google Sign-In from the customer UI (feature flag, e.g. `AUTH_GOOGLE_ENABLED=false`); keep the code.
- Never show raw Firebase auth errors to customers.
- No forced passwords.
- Use Firebase Anonymous Authentication as the guest identity: unique UID per guest, persists across app restarts (browser + Capacitor Android), data isolated per UID by rules.
- Collect email optionally, stored as `contactEmail` with `emailVerified: false`. An unverified email is NOT an account.
- Design for future account linking (`linkWithCredential` to Google / email-link) so guest data carries over. Document it in docs/FITME_AUTH_MIGRATION.md.
- Guest data needs a clear lifecycle and deletion policy.
- If Anonymous Auth is disabled in the Firebase project, enable it via the Firebase CLI / Identity Toolkit API; if that's not possible, mark it BLOCKED and say exactly what to click in the console.

### Status labels (use these only)
NOT STARTED, DISCOVERED, IN PROGRESS, IMPLEMENTED, BUILD VERIFIED, INTEGRATION VERIFIED, DEVICE VERIFIED, QA PASSED, QC PASSED, RELEASE READY, BLOCKED

### Definition of Done (a feature is COMPLETE only if all are true)
UI exists • interaction works • backend works (if needed) • data persists (if needed) • permissions handled • errors handled • loading/empty states work • security rules verified • tests pass • regression passes • docs updated.

### Working method for every phase
1. Read CLAUDE.md, docs/FITME_PROGRESS.md and the relevant docs first.
2. Inspect the related existing code before writing anything.
3. Work on a git branch: `feature/<phase-name>` from the latest main.
4. Implement in small commits with clear messages.
5. Write/extend tests (unit + Firestore rules emulator tests for any data change).
6. QA (prevention): review the change against requirements. QC (verification): actually run the app/tests and check real output. Don't approve your own work just because it compiles.
7. Regression: run the full test suite and build; check the existing screens still work.
8. Update docs/FITME_PROGRESS.md (feature, status label, evidence, blockers).
9. Run the Release Procedure below.

### Release Procedure (end of every phase)
1. `npm run build` (and lint/typecheck) — must pass with zero errors.
2. Run all tests, including Firestore rules tests in the emulator.
3. Bump version (2.1.x → next patch/minor) in package.json, the in-app version and android build.gradle (versionName + versionCode).
4. Commit, push the branch to GitHub, open a Pull Request with a summary, merge to main once checks pass. Tag the release (e.g. v2.2.0).
5. Deploy to Firebase project fit-me1: hosting, firestore rules, firestore indexes, storage rules, and functions — only the parts that changed. Never deploy rules that fail emulator tests.
6. Verify live: open https://fit-me1.web.app, confirm the new version number shows, test the new feature, check the browser console has no errors, check `firebase functions:log` for errors.
7. If live verification fails: roll back (previous hosting release / revert commit), then fix.
8. Build the Android debug APK (`npx cap sync android` + gradle assembleDebug) and confirm it builds.
9. Final report in simple language: what was done, status labels, live URL, GitHub PR link, version, what is BLOCKED and exactly why, what needs a real device/wearable test.

### Language for reports
The owner is not a developer. Write final reports in simple English (short sentences, no jargon). Never ask the owner to run terminal commands — do it yourself.

## PHASES (do all, in order)

### PHASE 0 – Full audit + fix current login issue

PART 1 – COMPLETE AUDIT (do not assume a feature works because its screen exists). Inspect: all source folders, components, pages, routes, services, Cloud Functions, Firestore collections, firestore.rules, storage rules, Firebase Auth setup, AI integrations, wearable code, Android/Capacitor config and plugins, env variables, existing tests, admin modules, docs, git history and branches. Trace every important feature from UI → service → backend → database → back to UI. Classify each item as: completed, partial, broken, missing, duplicate, dead code, unused dependency, missing integration, security risk, performance issue, data consistency issue, UI inconsistency. Check whether FitMe has any store / physical product / order module (needed for later admin shipping work) and record the answer.

Create:
- docs/FITME_MASTER_AUDIT.md
- docs/FITME_FEATURE_INVENTORY.md (every feature + status label + evidence)
- docs/FITME_ARCHITECTURE.md (current architecture + diagram in mermaid)
- docs/FITME_GAP_ANALYSIS.md
- docs/FITME_IMPLEMENTATION_ROADMAP.md (phases 1–10 below, adjusted to what you found)
- docs/FITME_SECURITY_AUDIT.md (first version: rules, keys in frontend, auth gaps)
- docs/FITME_PROGRESS.md (tracker used by all phases)

PART 2 – FIX THE CURRENT ISSUE: authentication
1. Find the exact root cause of the current Google Sign-In problem (web + Android: authorized domains, SHA-1/SHA-256 fingerprints, OAuth client IDs, redirect vs popup, Capacitor plugin config). Document root cause + permanent fix plan in docs/FITME_AUTH_MIGRATION.md. Do not finalize Google login now.
2. Hide Google Sign-In in the customer UI behind a feature flag. Keep the code.
3. Implement guest entry with Firebase Anonymous Auth, persistent across restarts on web and Android.
4. Simple onboarding in the existing UI style: welcome → optional email (no password) → consent & privacy acknowledgement → optional basic profile (age, height, weight, fitness level, goals, country/region, language, diet preference). Collect only what is needed. All skippable except consent.
5. Replace every raw Firebase error shown to customers with friendly messages + logging.
6. Update Firestore rules so each guest UID can read/write only their own data. Add emulator tests proving user A cannot read user B.
7. Make sure existing production users' data and existing login paths are not broken.

PART 3 – Release Procedure from CLAUDE.md (build, test, GitHub PR + merge + tag, Firebase deploy, live verification on https://fit-me1.web.app, Android debug build, report).
Then continue immediately with the highest-priority broken items from the audit that are quick fixes (crashes, broken navigation, failing saves) and release again. Don't start the big new modules yet — those are next phases.

### PHASE 1 – Data architecture, security rules, App Check
Design and implement one consistent data model (docs/FITME_ARCHITECTURE.md, data section) for: user profiles, guest sessions, consent records, goals, exercise catalogue, workout plans, workout sessions, yoga sessions, activity records, step records, wearable connections, heart rate, sleep, glucose, medication + dose logs, food diary, nutrition plans, notifications/reminders, subscriptions, admin roles, support tickets, orders (only if a store exists).
Rules:
- Private data under users/{uid}/... ; public catalogues (exercises, yoga, foods) read-only for users, write only for authorized admin roles.
- Stable IDs, server timestamps + user time zone stored, data source attribution (source, deviceId, measuredAt, syncedAt, entryType: measured/derived/estimated/manual), validation in rules + code, duplicate prevention (deterministic IDs / dedup keys), audit fields, retention rules, export support.
- Migrate existing data safely: back up first (export), write an idempotent migration, test on emulator, never delete old fields until verified.
- Rewrite firestore.rules and storage.rules with least privilege. Full emulator test suite for every collection and role.
- Enable Firebase App Check (reCAPTCHA Enterprise for web, Play Integrity for Android) in monitor mode first; document enforcement plan.
- Move any secret keys found in frontend to Cloud Functions + Secret Manager. Add basic rate limiting on AI functions.
- Remove sensitive data from logs.

Update docs/FITME_SECURITY_AUDIT.md. → Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 2 – Universal Timer Engine + Walking, Running, Cycling
A. Universal timer engine (one reusable engine for the whole app), documented in docs/FITME_TIMER_ENGINE.md:
- Modes: duration, repetitions, sets, intervals (e.g. 40s work + 20s rest), rest timers, custom sessions, countdown, stopwatch.
- Controls: start, pause, resume, finish, cancel.
- Time is calculated from stored timestamps (startedAt, pauses[]), NOT from counting a JS setInterval, so it stays correct after lock/background.
- Persist active session state locally + in Firestore so it recovers after app kill/restart/crash.
- Android: use a foreground service with ongoing notification for active workouts (Capacitor plugin or native code) so it keeps running when the screen is locked. Handle battery optimization honestly; document OS limits.
- Save: sessionId, activity, startTime, endTime, actualDuration, targetDuration, pauseDuration, metrics, dataSource, completionStatus.

B. Walking (normal, indoor, outdoor, brisk, power, treadmill, morning, evening, interval, incline, beginner, weight-management, challenges). Presets 5/10/15/20/30/45/60 min + custom. Steps, distance, pace, calorie estimate (labelled "estimate", MET-based with user weight), history. Example flow that must work: Walking → 30 Minutes → Start → pause/resume → Finish → actual duration + metrics saved → visible in history.

C. Running (outdoor, indoor, treadmill, beginner, jogging, intervals, sprints, endurance, distance-based, time-based, walk-run). GPS route only with permission, distance, pace, speed, splits, heart rate if a real source exists, personal records, history.

D. Cycling (outdoor, indoor, stationary, road, MTB, leisure, intervals, distance challenges). Distance, speed, GPS route, heart rate/cadence only if supported, calorie estimate, history.

Use the existing UI style. Tests: unit tests for timer math (pause/resume/background gaps), integration tests for saving sessions. Manually test in the browser and in the Android build; for lock-screen/app-switch/incoming-call/restart/battery-saver scenarios, test on an emulator and mark real-phone results as DEVICE VERIFIED only if actually done on a real device.
→ Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 3 – Exercise library
Build a scalable, searchable, filterable exercise catalogue (Firestore collection + seed script + admin-editable), documented in docs/FITME_EXERCISE_CATALOGUE.md.
Every item: id, name, regional names, English search names, translations (te, hi, ta, kn, ml where verified), category, target muscle, secondary muscles, equipment, difficulty, step-by-step instructions, default sets/reps/rest or duration, safety notes, contraindications, demo media (only licensed/own media; otherwise leave empty, no broken images), MET value for estimates.
Content:
- Gym/strength: chest, back, shoulders, biceps, triceps, forearms, legs, glutes, core, full body — bodyweight, dumbbell, barbell, bands, cable, machines, kettlebell, functional.
- Home: beginner, no-equipment, bodyweight, HIIT, circuits, mobility, flexibility, core, low-impact, senior-friendly, adaptive options.
- Indian & regional: Surya Namaskar, dand & baithak, traditional Indian strength exercises, Mallakhamb, akhada conditioning, classical-dance fitness (Bharatanatyam-inspired, Kuchipudi-inspired), folk dance fitness, Garba, Bhangra, Kolattam, traditional outdoor games.
- Sports & activities: cricket, badminton, football, basketball, volleyball, tennis, table tennis, swimming, hiking, trekking, jump rope/skipping, dancing, stair climbing. Do not invent medical benefits. Keep instructions factual and safe.

Strength logging: sets × reps × weight, rest timer (uses the Phase 2 engine), progress history, personal bests. Search works across English and regional names.
→ Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 4 – Yoga module
Dedicated Yoga module (docs/FITME_YOGA_CATALOGUE.md). Categories: beginner, intermediate, advanced, morning, evening, weight management, flexibility, relaxation, meditation, breathing practices, chair yoga, senior-friendly. Asanas at least: Tadasana, Vrikshasana, Trikonasana, Bhujangasana, Adho Mukha Svanasana, Virabhadrasana (I/II), Setu Bandhasana, Balasana, Vajrasana, Sukhasana, Pawanmuktasana, Shavasana, Surya Namaskar sequences. Plus safe breathing practices and guided meditation sessions.
Each item: Sanskrit name, English name, Telugu name (only where verified), difficulty, instructions, duration, breathing guidance, safety precautions, contraindications, demo media (licensed only), sequence info. Features: guided sequences using the timer engine, rest intervals, audio instructions (text-to-speech in the chosen language where supported), custom routine builder, session history. Advanced breathing (e.g. kapalabhati, breath retention) and difficult poses must show safety warnings and are not auto-recommended to beginners, pregnant users or users with flagged conditions.
→ Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 5 – Steps, Health Connect, HealthKit, wearables, health dashboard
A. Step counting: Android step sensor + Android Health Connect; iOS HealthKit (prepare code + capability config even if no iOS build yet). Daily, hourly (if available), weekly, monthly trends, step goals, reminders, distance estimate, active time, source attribution, sync history. Deduplication: if phone and watch record the same walk, don't add both. Use Health Connect's aggregated data where possible, otherwise source priority + time-overlap reconciliation. Manual corrections are clearly labelled "Manual".

B. Wearables: build an adapter architecture (one interface, one adapter per source). Research and write docs/FITME_WEARABLE_INTEGRATION.md with a capability matrix for: Samsung Galaxy Watch, Fitbit, Xiaomi Smart Band, Amazfit, Garmin, Google Pixel Watch, Noise, boAt, OnePlus Watch, Apple Watch, WHOOP, Oura — columns: connection method, official API/SDK, metrics, read/write permissions, historical data, live data, sync frequency, limitations, India availability, credentials needed, pricing. Preferred path: Android → Health Connect (most Indian brands sync into it via their own apps), Health Services for Wear OS workouts, BLE only where an official protocol exists (e.g. standard BLE Heart Rate profile). iOS → HealthKit. Cloud → official Fitbit/Garmin/Oura/WHOOP APIs (mark BLOCKED if developer credentials are needed and list exactly what to apply for). UI: connect, disconnect, permission management, status, last sync, sync error, data source, reconnect.

C. Health dashboard (docs/FITME_HEALTH_TRACKING.md): heart rate (current only if a live source exists, resting, average, workout, trends, zones if data supports), HRV & stress (clearly marked measured / provider-derived / estimated, never a diagnosis, with breathing exercise suggestions), sleep (duration, start/end, stages if available, consistency, goals, bedtime reminders), SpO2, respiratory rate, skin temperature, active energy, active minutes, weight, BMI, body composition — unsupported metrics clearly labelled "Not available from your device".

Permissions are requested in context (when the user opens that feature), with a short explanation of why. Android manifest + Health Connect permission declarations + privacy policy link as required by Google Play. Anything not tested with real hardware → "AWAITING HARDWARE VERIFICATION" in docs/FITME_DEVICE_TEST_REPORT.md.
→ Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 6 – Diabetes, medication, reminders
A. Diabetes module (docs/FITME_DIABETES_MODULE.md):
- Manual glucose entry: value, unit (mg/dL or mmol/L with correct conversion), date, time, context (fasting, before meal, after meal, random, bedtime), notes.
- Daily history, weekly/monthly charts, trends, personal target ranges (user enters ranges given by their doctor; show general reference ranges only as information), PDF/CSV export, reminders.
- Very low / very high readings → clear urgent-care guidance message (no diagnosis, no dose advice).
- CGM: research official integrations (Health Connect blood glucose records, vendor APIs such as Dexcom/Abbott where officially available in India). Read glucose from Health Connect if present. Never mark CGM live until tested with a real source.
- Manual vs device-sourced values clearly labelled. Medical disclaimer visible.

B. Medication module (docs/FITME_MEDICATION_MODULE.md):
- Fields: medicine name, strength, prescribed dosage, schedule, frequency, start/end date, before/after food, prescriber notes, reminder times.
- Daily schedule, reminders, Taken / Skipped / Snoozed / Missed, history, refill reminders, adherence %, monthly report.
- Prevent duplicate reminders (idempotent scheduling keyed by medicationId + time). Reminders survive app restart and phone reboot (Capacitor Local Notifications, exact alarms where permitted, with honest fallback).
- Never change dosages, never generate treatment instructions.

C. Notification system (shared): configurable reminders for walking, exercise, yoga, meals, water, medication, sleep, glucose entry, goals. Respect quiet hours, time zones, user preferences. Request notification permission contextually. Web uses FCM/web push where supported.
→ Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 7 – Nutrition, food scanner, meal plans, personalized plans
A. Food database (docs/FITME_NUTRITION_SYSTEM.md): Indian (South, North, regional), Western, homemade recipes, packaged foods, restaurant meals; veg / vegan / non-veg tags; breakfast, lunch, dinner, snacks, beverages; ingredients; portions in Indian household measures (katori, cup, piece, ladle, roti, idli count, etc.) + grams; calories, protein, carbs, fat, fiber, micronutrients where available. Use reliable sources (e.g. IFCT 2017 / NIN data, Open Food Facts for barcodes) and record the source per item. Search across English and regional names.

B. Food scanner — verify and fix the real end-to-end flow: Camera → capture → upload (Storage, owner-only) → AI analysis in a Cloud Function (secret key server-side) → food identification → portion estimate → nutrition → user confirms/edits → saved in food diary. Also gallery upload and barcode lookup. Handle errors, timeouts, low-confidence results ("please confirm"). No fake/mock AI responses in production.

C. Meal planning: based on diet preference, regional cuisine, goals, available ingredients, allergies, budget, and health constraints the user entered. Editable plans. Disclaimer: not a replacement for a clinical dietitian.

D. Personalized fitness planning engine: uses age, height, weight, fitness level, goals (weight loss, weight gain, muscle, general fitness, endurance, flexibility, healthy lifestyle, diabetes lifestyle tracking), activity history, equipment, schedule, diet and region. Generates daily/weekly/monthly workout, yoga, walking and nutrition plans — all editable. AI must never override medical restrictions or clinician instructions entered by the user; apply safety filters before showing a plan.
→ Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 8 – Languages, user journey, offboarding, responsive UI
A. Multilingual: extensible i18n system. English, Telugu, Hindi, Tamil, Kannada, Malayalam. Proper Noto fonts, no text overflow, consistent terminology, exercise/yoga/food names searchable in English and local names. Medical terms: keep accurate (keep English term in brackets if a translation is uncertain). Mark machine translations for human review in docs.

B. Complete user journey A–Z (docs/FITME_USER_JOURNEY.md) and make it work end to end: first launch (splash, welcome, language, region, accessibility) → onboarding (guest, optional email, consent, basic profile, goals, preferences) → contextual permissions (camera, notifications, activity, Health Connect, location, Bluetooth, HealthKit — each with "why") → personalization → daily use (dashboard, steps, food, workout, yoga, health, water, sleep, medication, progress) → reminders → offboarding.

C. Offboarding / privacy (India DPDP Act 2023 aligned, plus Google Play & App Store health data rules): export my data (JSON + CSV/PDF), disconnect devices, revoke permissions, subscription cancellation instructions, delete account and health records (Cloud Function that deletes all user subcollections + Storage files + auth user), confirmation, explanation of any legally required retention. Guest data lifecycle and auto-cleanup policy for inactive guests (documented, with a safe scheduled function).

D. Responsive & UI quality pass (without redesigning): small/large phones, tablets, desktop, large font scale, all languages. Check touch targets, loading/empty/error/success states, forms, modals, timers, charts, camera, scrolling. No horizontal overflow, broken images, overlapping content, dead links, placeholder screens.
→ Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 9 – Admin panel (RBAC)
Audit the existing admin dashboard and complete it — do not create a second admin app. Document in docs/FITME_ADMIN_RBAC.md.
Roles (Firebase custom claims set only by a Super Admin through a Cloud Function, enforced in Firestore rules and functions):
- Super Admin: dashboard, user overview, role management, access control, feature flags (including the Google Sign-In flag), app configuration, pricing, subscription config, audit logs, security monitoring, system health, data export, content management (exercise, yoga, food catalogues).
- User management: list, search, filters, status, registration date, country, subscription, activity overview, support history — health data visible only per role permission.
- Nutritionist: dashboard, assigned users, meal plans, food recommendations, nutrition reports, consultation notes, follow-ups.
- Fitness coach: assigned users, fitness & workout plans, exercise library, progress, coaching notes, session history.
- Support: tickets, issue tracking, account support, status, escalation, customer communication.
- Operations/Shipping: ONLY if Phase 0 found a real store/order module. If yes: orders, payment status, inventory, shipments, courier, tracking, dispatch, delivery, returns, refunds, notifications. If no: do not build fake shipping; document an optional future module.

Sensitive health data access for nutritionist/coach requires explicit user consent + assignment; every access is written to an audit log. Least privilege everywhere. No client-side admin flags. Rules tests for every role (allowed and denied cases). Manually test each role with separate test accounts.
→ Run the Release Procedure, update docs/FITME_PROGRESS.md, then go straight to the next phase.

### PHASE 10 – Full QA/QC, performance, release readiness, final deploy
A. QA plan (docs/FITME_QA_TEST_PLAN.md): test cases for every feature — unit, integration, API/functions, database, Firestore rules, auth, Android, iOS integration readiness, UI, accessibility, performance, background execution, wearable, end-to-end (Playwright for web), regression.

B. QC execution (docs/FITME_QC_REPORT.md) — actually run and record real results for: walk 20 min, walk 30 min, pause/resume, finish workout, lock phone during workout, reopen app, step sync, duplicate wearable data, heart rate sync, manual glucose entry, medication reminder, food scan, gallery upload, AI analysis, nutrition diary, language switching, notification permission, guest session persistence. Things that need a real phone/watch and were not done → "AWAITING HARDWARE VERIFICATION" in docs/FITME_DEVICE_TEST_REPORT.md, with a simple step-by-step checklist the owner can follow on his phone.

C. Performance (docs/FITME_PERFORMANCE_REPORT.md): bundle size, code splitting, lazy loading, image optimization, Firestore read/write counts and indexes, function cold starts and latency, memory, battery, offline handling, retry on network failure. Run Lighthouse on https://fit-me1.web.app and record scores before/after.

D. Security final check: rules, auth boundaries, App Check enforcement, secrets, rate limits, logs, roles, export, deletion, consent. Update docs/FITME_SECURITY_AUDIT.md.

E. Release readiness (docs/FITME_RELEASE_READINESS.md): what is RELEASE READY, what is BLOCKED, and the checklist for Play Store and App Store (re-enabling Google Sign-In / email verification with account linking, privacy policy, Health Connect declaration, data safety form, target SDK, signing, App Store HealthKit entitlements).

F. Final Release Procedure: merge to main, tag the release, deploy everything to fit-me1, verify live, build Android release-ready debug APK, and give a final simple report with: version, live URL, GitHub link, feature inventory summary with status labels, device compatibility matrix, open blockers and exactly who/what is needed to clear each one.

## FINAL CHECK BEFORE YOU SAY "DONE"
- main branch on GitHub has all work, merged and tagged, no uncommitted changes.
- Firebase fit-me1: hosting, firestore rules + indexes, storage rules and functions all deployed from main; `firebase deploy` output had no errors.
- https://fit-me1.web.app opens, shows the new version number, guest entry works, no console errors, no Google Sign-In button visible to customers.
- Every feature in docs/FITME_FEATURE_INVENTORY.md has an honest status label with evidence.
- All docs listed in the phases exist and are up to date.
- Final simple report given: version, live URL, GitHub PR/tag links, what works, what is BLOCKED and exactly what is needed from me, and the phone test checklist.
