# FitMe product review: implementation summary

## Pass on `feat/master-2.14-qa`, 29 December 2026

Built directly onto `origin/ccr-e653337b-g4rwtg` (`6c3def7`, `2.14.0`) without duplicating existing collections, auth architecture, or components. **Not deployed (`NO-GO`).**

| Area | Change Summary | Key Files |
|---|---|---|
| Free Launch & Zero Cashfree Redirects | Added `policyLoaded` guard in session state so cold starts/offline loads never flash paywalls; disabled active Cashfree checkout modal on `/pricing` in runtime & static prerender (`PricingPage` links straight to `/app/` free use). | `src/data/session.ts`, `src/data/auth.ts`, `src/features/plans/PlanPrompts.tsx`, `src/features/website/pages/PricingPage.tsx`, `scripts/prerender-site.mjs` |
| Home Dual Calorie Ring | Assigned **Outer Ring = Calories Burned** (green -> completed green at goal) and **Inner Ring = Calories Consumed** (semantic red `<85%`, deeper warning red `85–100%`, over-target red `>100%`); wrapped ring in button opening `/food`; matched legend dots. | `src/index.css`, `src/components/ui/ProgressRing.tsx`, `src/features/home/HomeScreen.tsx` |
| Dedicated Water Screen & Health Overview | Created standalone `/water` route (`WaterScreen`) with `100, 150, 200, 250, 300, 500 ml` presets, remaining ml + hydration %, duplicate-tap guard; redirected `/health/water` -> `/water`; changed `/health` default tab from `water` to `overview` showing heart & watch metrics cleanly. | `src/features/health/WaterScreen.tsx`, `src/features/health/WaterPanel.tsx`, `src/features/health/HealthScreen.tsx`, `src/app/App.tsx`, `src/app/routes.ts`, `src/lib/appPaths.ts`, `vite.config.ts`, `src/domain/reminders.ts` |
| Persistent Notification Center | Numeric unread count badge; opening sheet preserves unread state (`data-unread="true"`) until explicit Mark Read / Mark All Read; today/yesterday/date grouping; tap-to-navigate by category without deleting notifications. | `src/features/inbox/InboxButton.tsx` |
| Multilingual Resources | Added & translated new keys cleanly across `en`, `te`, `ta`, `hi`, `kn`, `ml`. | `src/locales/{en,te,ta,hi,kn,ml}.json` |
| Automated Verification | Added 4 Vitest component suites and ran Chrome headless verification on built `dist/` across `390x844` and `1280x800`. | `src/features/home/__tests__/CalorieRing.test.tsx`, `src/features/health/__tests__/WaterAndHealth.test.tsx`, `src/features/inbox/__tests__/InboxButton.test.tsx`, `src/features/website/__tests__/PricingPageFreeLaunch.test.tsx` |

---

23 December 2026. Branch `feature/product-review` from 2.13.0 (`df8f041`). Local only: not pushed, not deployed, not published. Version number unchanged.

## The 27 required features

Only the titles were supplied (the detailed text was asked for). Status against the titles:

| # | Feature | Status | Note |
|---|---|---|---|
| 1 | Complete profile | PARTIAL | Existing edit sheet kept; completeness card added. No new fields |
| 2 | Personal information | PASS (existing) | Name, birth date, sex, country, region, city, photo |
| 3 | Health information | PARTIAL | Height, weight, target, activity, diet, allergies, goals exist; no health-conditions field (needs a decision) |
| 4 | Permissions and privacy dashboard | PASS | Existing permissions list plus the new Your data card |
| 5 | Connected accounts and devices | PASS (existing) | Emulator-proven; real devices not tested |
| 6 | Data transparency | PASS | Your data card with real counts and who can see what |
| 7 | Dual calorie ring | PASS | Food and activity |
| 8 | Accurate nutrition calculations | PASS in code; FAIL live | Live food list still needs its update (O-01) |
| 9 | Dedicated water tracking | PASS (existing) | Audited, no fault |
| 10 | Complete health overview | PASS (existing) | Audited; safety texts translated |
| 11 | Device connection workflow | PASS on the emulator | Hardware not tested |
| 12 | Persistent notification centre | PASS on the web | Phone paths built, not run on a device |
| 13 | Language selection before onboarding | PASS | Web and Android emulator |
| 14 | Complete application localization | PARTIAL | Telugu, Tamil, Hindi 83 %; Kannada, Malayalam 64 %; no native review |
| 15 | FitMe Points | PASS | |
| 16 | Secure points ledger | PASS | |
| 17 | Future reward architecture | PARTIAL | Designed and documented; nothing built |
| 18 | Ethical behavioural engagement | PASS | Rules tested; weekly reflection not built |
| 19 | Home dashboard information architecture | PASS | |
| 20 | Complete onboarding | PASS (existing) | Translated; Android first-run fault fixed |
| 21 | Offboarding and account management | PASS (existing) | |
| 22 | Data export and deletion | PASS | Points added to the in-app export |
| 23 | Food history and repeat logging | PASS (existing) | |
| 24 | Regional Indian food search | PASS in code | Malayalam fixed; live needs functions deploy and seed |
| 25 | Food quantity and nutrition calculation | PASS (existing) | |
| 26 | Wearable and health data synchronization | PARTIAL | Emulator only |
| 27 | Responsive web and Android compatibility | PARTIAL | Chrome at 5 widths and Android 16 emulator; no real phones, no other browsers here |

## What was built

| Part | Files |
|---|---|
| Language screen | `src/features/auth/LanguageFirst.tsx`, `src/lib/i18n.ts`, `SignInScreen.tsx`, `LanguagePicker.tsx` |
| Notification centre | `src/features/inbox/InboxButton.tsx`, `src/data/inbox.ts`, `src/data/reminders.ts`, `src/app/NotificationsSync.tsx`, `firestore.rules` |
| FitMe Points | `functions/src/member/points.ts`, `member.ts`, `src/data/points.ts`, `src/features/points/PointsCard.tsx`, `src/app/Shell.tsx`, `src/data/records.ts`, `firestore.rules` |
| Dual ring and Home order | `src/components/ui/ProgressRing.tsx`, `src/domain/energy.ts`, `src/features/home/HomeScreen.tsx` |
| Profile completeness, Your data | `src/domain/profileStatus.ts`, `src/features/settings/YourData.tsx`, `SettingsScreen.tsx`, `src/data/offboarding.ts` |
| Android Back button | `src/lib/backButton.ts`, `src/components/ui/Sheet.tsx`, `src/app/App.tsx` |
| Product events | `src/lib/track.ts` and seven call sites |
| Fixes | `BatteryOptimizationPrompt.tsx`, `Button.tsx`, `PlanPrompts.tsx`, `functions/src/foods/search.ts`, `dishes.ts` |
| Translations | `src/locales/te.json`, `ta.json`, `hi.json`, `kn.json`, `ml.json` (and the language screen in all 12) |
| Tests and tools | 10 test files added or extended; `e2e/engage.cjs`, `e2e/journeys.cjs`, `e2e/ui-audit.cjs`; e2e helpers and Android scripts follow the language screen |

## Numbers

- 70 code, test and configuration files changed, plus 29 reports and screenshots.
- Database: 1 new owner-read, server-write subcollection; 1 rule widened in a limited way. No migration. No index.
- Server: 1 new action inside an existing function. No new function, no new secret.
- Dependencies: none added or removed.
- Native projects and release workflows: not touched.

## Honest limits

See `FITME_BUG_AND_DEFECT_REGISTER.md` (open items) and `FITME_RELEASE_READINESS.md`.
