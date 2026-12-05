# FitMe implementation roadmap (Phases 0-10)

Based on the owner's master prompt (`FITME_MASTER_PROMPT.md`) and adjusted to what the Phase 0 audit found
(`FITME_MASTER_AUDIT.md`, `FITME_GAP_ANALYSIS.md`). Live progress: `FITME_PROGRESS.md`.
Every phase ends with the Release Procedure in `CLAUDE.md` (build, tests, PR + merge + tag, deploy to fit-me1, live
check, Android build) and a new version number.

| Phase | Version | Scope (adjusted) | Main outside blockers |
|---|---|---|---|
| 0 | 2.2.0 | Audit docs. Guest entry (Anonymous Auth), Google hidden, onboarding (optional email, consent, skippable profile), friendly errors, guest rules tests. Then quick fixes 2.2.1: website contact messages shown in Admin > Support (M1), deletion requests listed for staff (M2), barcode daily limit (S9), clear the device cache on sign-out (S7), no Android backup of health data (S6), failed saves shown to the user (D3). | None for code. Google sign-in fix needs Google Cloud console and Play Console steps (owner). |
| 1 | 2.3.0 | One data model doc; provenance label on every value (Measured / Device-derived / Estimated / Manual entry + source + time); server `billingCountry` (S2); free-stage rule for guests (S3, owner decision); AI rate limits per uid + device; App Check in monitor mode (web reCAPTCHA Enterprise key, native plugin init) with an enforcement plan; rules for every new collection with tests; remove unused rule surface; logs without personal data. | reCAPTCHA Enterprise key and Play Integrity registration need console clicks (owner) if the deploy account cannot do it. |
| 2 | 2.4.0 | Timer engine from timestamps (startedAt + pauses), persisted locally and in Firestore, recovers after kill; modes duration / reps / sets / intervals / rest / countdown / stopwatch. Walking, running, cycling presets and history on top of the existing route tracker and live notification. | Real-phone lock/battery tests (owner phone checklist). |
| 3 | 2.5.0 | Exercise catalogue in Firestore (seed + admin edit): gym, home, Indian and regional, sports; MET values; search across English and regional names; strength log with rest timer and personal bests. Only licensed/own media. | Verified translations for te/hi/ta/kn/ml names (human review). |
| 4 | 2.6.0 | Yoga module: asanas, breathing, meditation, sequences with the timer engine, text-to-speech, routine builder, safety gates for advanced practices. | Licensed media; verified Telugu names. |
| 5 | 2.7.0 | Steps (Health Connect / step sensor / HealthKit code), dedup by source priority and overlap, wearable adapter architecture and capability matrix, health dashboard (heart rate, HRV, sleep stages, SpO2...) with "Not available from your device". | Real watches and phones: AWAITING HARDWARE VERIFICATION. Cloud vendor APIs need developer accounts (Fitbit, Garmin, Oura, WHOOP). |
| 6 | 2.8.0 | Diabetes: glucose entry with unit conversion, charts, personal ranges, urgent-care guidance, export; medication: schedule, Taken/Skipped/Snoozed/Missed, adherence, refill reminders; shared reminder system. CGM via Health Connect only when a real source is tested. | CGM hardware; vendor APIs (Dexcom/Abbott) availability in India. |
| 7 | 2.9.0 | Food database with Indian household measures and source per item (IFCT 2017 / NIN where licensed, Open Food Facts), photo scan flow check, meal planning and personal planning engine with safety filters. | IFCT data licence check. Gemini key already on the server. |
| 8 | 2.10.0 | Kannada and Malayalam, fill missing strings in all languages (machine translations marked for review), A-Z user journey, offboarding (export JSON/CSV/PDF, delete everything incl. D1 items, inactive-guest clean-up after 180 days), responsive pass. | Human review of translations. |
| 9 | 2.11.0 | Admin RBAC: extend the existing roles with nutritionist, coach, support; consent + assignment for health data access; audit log for every access; rules tests per role. No shipping module (no store exists). | Separate test accounts per role. |
| 10 | 3.0.0 | QA plan, QC report, device checklist for the owner, performance report (Lighthouse before/after, function capacity P1), final security check, release readiness for Play Store and App Store. | Play Console, Apple Developer account, real devices. |

## Decisions the owner will be asked about (listed in `FITME_PROGRESS.md`, work continues with safe defaults)

1. Do guests get the 7-day Welcome Unlock and the free trial? Default until decided: yes (current behaviour), with
   AI daily limits per device added in Phase 1.
2. Re-enable Google sign-in after the console fixes in `FITME_AUTH_MIGRATION.md`? Default: hidden.
3. Inactive-guest clean-up after 180 days? Default: yes, built in Phase 8 with a dry run first.
