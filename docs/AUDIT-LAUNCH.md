# FitMe 2.1 pre-launch audit

Date: 29 November 2026. Against `docs/PRD.md` (sections 7, 8, 11, 12, 13, 14) and the code on `ccr-e653337b-g4rwtg` at `ebba0ca` (release 2.0.2).
Out of scope for this release (unchanged on purpose): payment gateway and checkout code, trainers, Store (stays "Coming soon"), iOS store publishing.

Status: **Done** works with real data and is tested. **Partial** works but misses part of the requirement. **Missing** not built. **Broken** built but does not work.
The "After 2.1" column is filled in when the fix is finished and tested (see `docs/TEST-RESULTS-2.1.md`).

## Modules (PRD section 7)

| # | Module / feature | PRD requirement | Status at 2.0.2 | Evidence | Fix in 2.1 | After 2.1 |
|---|---|---|---|---|---|---|
| 1 | Onboarding and health profile | Profile fields; BMI, BMR (Mifflin-St Jeor), TDEE, calorie, macro, water targets | Done | `src/features/onboarding/Onboarding.tsx`, `src/domain/calculators.ts`, tests in `src/domain/__tests__` | Use the same profile times (wake, sleep, work) as smart reminder defaults | Pending |
| 2 | Dashboard | Eaten / burned / left, macros, water, steps, workout, sleep, weight, schedule; each card opens its module | Partial | `src/features/home/HomeScreen.tsx`; "today's schedule" has no source because the planner cannot plan ahead | Today's planned items card from `schedule` | Pending |
| 3 | Nutrition | Slots, search, manual, saved meals, recipe builder, edit/delete/undo, duplicate detection | Done | `src/features/food/AddFoodSheet.tsx:252` (duplicate), `src/data/records.ts` (`savedMeals`, `recipes`) | Long history list kept light (render on scroll) | Pending |
| 3b | Micronutrients | Premium | Done | `foodMicros` gated in `firestore.rules:147` | None | Pending |
| 4 | AI food scanner | Photo to items with range; review before saving; barcode | Partial | Photo scan with ranges `src/features/food/ScanFood.tsx:16-27`; **no barcode scan** anywhere in `src/features/food` | Barcode scan (camera `BarcodeDetector` on web and Android WebView, typed barcode fallback) looked up in Open Food Facts | Pending |
| 5 | Water | Quick add, custom, target, history | Done | `src/features/health/WaterPanel.tsx` | Add from a reminder action | Pending |
| 6 | Workouts | Library with demos, timer, sets/reps, rest timer, history, custom builder; AI generator Pro | Partial | Library, timer, rest timer `src/features/workouts/WorkoutsScreen.tsx:245,374`; **generator is a "coming soon" label** (`workouts.generatorSoon`, line 311); no saved custom routines | AI workout generator (Cloud Function, preview, save as routine only after approval); saved routines | Pending |
| 7 | Steps and devices | Health Connect / HealthKit, source on every synced value | Done | `src/data/healthSync.ts`, source badge `BodyPanels.tsx:486` | None | Pending |
| 8 | Planner | Daily/weekly/monthly; add, edit, delete, skip, repeat, reschedule, complete; AI auto-planner; missed items rescheduled only with approval | **Missing** (only a calendar of past logs) | `src/features/planner/PlannerScreen.tsx:31-35` says planning ahead "arrives in Phase 4"; no writes to `schedule` anywhere | Planned items in `users/{uid}/schedule` with repeat, skip, complete, reschedule; missed-items review that asks first; AI auto-planner with preview and approval | Pending |
| 9 | Weight and body | Weight, measurements, private progress photos, trend, plateau | Partial | Weight and waist/chest/hip `BodyPanels.tsx:59-78`, plateau `src/domain/progress.ts`; **no progress photos** (Storage rule exists, `storage.rules:16`, but no screen) | Progress photos: front/side/back, camera or gallery, compressed, owner-only Storage, timeline, before/after compare, blur until tapped, delete, export, deletion | Pending |
| 10 | Sleep | Manual or device, schedule, history | Done | `BodyPanels.tsx` sleep panel, `sleepLogs` | Bedtime reminder | Pending |
| 11 | Jai and Jaya | Chat and voice, user language, distinct voices, real data only, nothing saved without confirmation | Partial | Text chat `src/features/coach/CoachSheet.tsx`, `functions/src/ai/coach.ts`; **no voice at all** (no speech recognition or speech output anywhere in `src`) | Push-to-talk speech input and spoken replies (Android plugin + Chrome Web Speech), microphone primer, transcript, stop, text fallback, separate Jai / Jaya voices | Pending |
| 12 | AI hub | Scanner, meal-plan, workout and plan generators in one place | **Missing** | Only `FEATURE_TIERS` keys `mealPlanGenerator`, `workoutGenerator`, `aiPlanner` exist (`src/domain/policy.ts:21-31`); no function or screen | `aiGenerate` Cloud Function (meal plan, workout, week plan), AI hub screen, previews, save only after approval | Pending |
| 13 | Progress and reports | Daily summary free; weekly, monthly, yearly reports and PDF export Pro | Partial | Daily summary on Home; **no reports, no PDF** | Weekly / monthly / yearly report with charts, preview, download and share as PDF, user language and units, medical note | Pending |
| 14 | Goals and habits | Goals, streaks, badges, no guilt messages | Done | `src/domain/progress.ts` (`currentStreak`, `earnedBadges`), `HealthScreen.tsx:53` | Copy check: no guilt wording | Pending |
| 15 | Reminders | Meal, water, workout, sleep, weigh-in; each on/off | **Missing** | Only a "reminders" push channel `src/data/push.ts:13-17`; no scheduling anywhere. `reminders` tier is `pro` (`policy.ts:29`) but owner decided Free | Smart reminders on the device (`@capacitor/local-notifications`), settings in Firestore, quiet hours, master switch, actions (Add water, Snooze, Done), web reminders while open, tier default `free` and editable in Admin | Pending |
| 16 | Subscriptions | Paywall, plans, restore, manage | Out of scope | Free Launch Mode stays on | Plans text shows reminders as Free | Pending |
| 17 | Trainers | Post-launch | Out of scope | | | |
| 18 | Store | "Coming soon" + Notify me | Done | `src/features/store/StoreScreen.tsx` | None | Pending |
| 19 | Profile and settings | Profile, units, language, theme, notifications, privacy, export, deletion | Partial | `src/features/settings/SettingsScreen.tsx`; notifications section only asks for permission; **export has no photos** (`functions/src/account/exportData.ts` reads Firestore only) | Notifications settings page; export includes progress photo links | Pending |
| NB | Nova Bar | Floating pill; Android ongoing notification | Partial | In-app pill `src/app/NovaBar.tsx` ("Native Live Activities come later", line 14) | Android live notification (workout timer, GPS distance, Pause / Resume / Stop; optional daily steps and calories left), in sync with the pill | Pending |

## Cross-cutting areas

| Area | Requirement | Status at 2.0.2 | Evidence | Fix in 2.1 | After 2.1 |
|---|---|---|---|---|---|
| Sign-in: Google (APK) | Works in the release build | Partial (H1) | Upload key SHA-1 matches an OAuth client in `android/app/google-services.json`; release-workflow step registers missing fingerprints. Debug key not registered | Release workflow also registers the debug key and fails if the release key has no OAuth client | Pending |
| Sign-in: email, reset | Sign-up, sign-in, wrong password, reset email | Done | `src/data/auth.ts:251`, emulator smoke test | Emulator test for wrong password and reset | Pending |
| Sign-in: phone OTP | Real flow + test number | Partial | `signInWithPhone` code exists; Firebase console test number cannot be set from here (no console access) | Listed as owner step | Pending |
| Sign-in: account linking | Same email, two methods | Partial | Only a friendly error `auth.ts:353` | Offer "sign in with your first method, then link" and link credentials | Pending |
| Deactivated account | Friendly message | Done | `auth.errors.disabled` | None | Pending |
| Error reporting | Errors to Crashlytics / Analytics | Partial | Analytics `exception` events `src/lib/errors.ts:16-20`; no native Crashlytics plugin | Keep Analytics; native Crashlytics needs a new native plugin and Gradle plugin; listed | Pending |
| Account deletion | Firestore, Storage, Auth removed; web page | Done | `functions/src/account/deleteAccount.ts:14-23` (includes `users/{uid}/` files) | Test also covers progress photos | Pending |
| Data export | All user data | Partial | No Storage files | Photo links added | Pending |
| Sync and offline | Firestore cache, sync within a minute | Done | `e2e/sync.cjs` 3.5 s / 0.9 s | Re-run in 2.1 | Pending |
| Time zones | "Today" in the user's zone, after midnight | Done | `src/domain/dates.ts` tests | Reminder scheduling tests across zones | Pending |
| Performance | Cold start < 3 s, 60 fps lists, no leaks | Partial | Not measured on Android; long food history renders every row | Measure cold start on the emulator, render long lists on scroll, check duplicate listeners | Pending |
| Accessibility | Labels, contrast, 48 dp targets, 200% text | Done on web (Lighthouse 99-100) | Lighthouse runs | Check new screens with axe | Pending |
| Languages | 10 languages complete, RTL | Partial | Key counts: en 1147, hi/te 824, ta 815, ar 822, de/es/fr/id/pt 693; missing keys fall back to English | New 2.1 strings in all 10 languages; older gaps filled where possible | Pending |
| Privacy | Consents, private photos, disclaimer | Done for existing data | `firestore.rules`, `storage.rules` | Progress photos never in analytics, blurred by default option, owner-only rules with tests | Pending |
| Dark mode | Every screen | Done | Tokens in `src/index.css` | New screens use tokens only | Pending |
| No sparkle / star icons | Rule 11 | Done | `src/test/no-sparkles.test.ts`, ESLint | None | Pending |

## Summary

- **Missing at 2.0.2:** reminders, planner planning (add/repeat/skip/reschedule), AI hub and generators, progress photos, PDF reports, voice chat, barcode scan, Android live notification.
- **Partial:** Google sign-in proof (H1), account linking, export without photos, native Crashlytics, languages other than English, performance not measured on Android.
- **Broken:** nothing found in the existing flows (2.0.2 checks still pass).
