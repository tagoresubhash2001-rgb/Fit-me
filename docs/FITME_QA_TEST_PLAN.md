# FitMe QA test plan (Phase 10)

Version 2.11.x, 6 December 2026. This plan lists **how** every part of FitMe is tested, where the tests live and
when they run. The results of the runs are in `FITME_QC_REPORT.md`. Real phone and watch checks are in
`FITME_DEVICE_TEST_REPORT.md`.

## 1. Test layers

| Layer | Tool | Where | Size today | When it runs |
|---|---|---|---|---|
| Unit: maths and rules (BMR, TDEE, macros, steps, heart, sleep, glucose, medicines, plans, prices, policy, roles, care team) | Vitest | `src/domain/__tests__/`, `src/**/__tests__/` | 42 files, 298 tests | Every push (CI `app`) |
| Component and guard tests (no hard-coded strings, no sparkle icons, layout guard, no prices before approval) | Vitest + React Testing Library | `src/test/`, `src/features/**/__tests__/` | included above | Every push |
| Cloud Functions (API) | Vitest | `functions/test/` | 15 files, 110 tests | Every push (CI `functions`) |
| Database rules: Firestore and Storage | `@firebase/rules-unit-testing` on the emulator | `tests/rules/` | 82 tests | Every push (CI `emulator-tests`) |
| Auth (guest, email, sign-out, Google hidden) | Playwright on the Emulator Suite | `e2e/guest-auth.cjs`, `e2e/web-app.cjs` | 2 scripts | Every push, in Chrome, Firefox and Safari engines |
| End to end, web (all main journeys) | Playwright on the Emulator Suite | `e2e/*.cjs` (list in section 3) | 14 scripts in the CI chain | Every push, 3 browser engines |
| Live smoke test (real site, new guest) | Playwright on https://fit-me1.web.app | scratch script, results in `FITME_PROGRESS.md` | 14 checks | After every deploy |
| Android build | Gradle | CI job `android-debug` | unsigned debug APK | Every push |
| Android on an emulator (install, guest entry, screens) | adb + Python UI driver | `e2e/android/*`, `android-release.yml` | smoke, cold start, features | On release (BLOCKED while the signing key cannot be read: billing) |
| iOS readiness | Code review only | `FITME_RELEASE_READINESS.md` | - | No Mac or Apple account: BLOCKED |
| Accessibility | Lighthouse, keyboard test | `e2e/a11y-keyboard.cjs`, Lighthouse | accessibility score 99 to 100 | Each release |
| Performance | Lighthouse, frame-rate script | `e2e/perf.cjs`, `FITME_PERFORMANCE_REPORT.md` | 4 Lighthouse runs | Each release |
| Background work (walks, timers) | Playwright with a fake clock | `e2e/qc-walks.cjs`, `e2e/timer.cjs` | 20 and 30 minute walks | Every push |
| Wearables and health apps | Unit tests of the sync maths + real hardware checklist | `healthSync.test.ts`, `steps.test.ts`, `heart.test.ts`, `FITME_DEVICE_TEST_REPORT.md` | - | Hardware: AWAITING HARDWARE VERIFICATION |
| Regression | All of the above | CI on every pull request | - | A pull request is merged only when all checks are green |

## 2. Test cases per feature

Each line is one test case: what is checked and which test proves it.

| Area | Test case | Test |
|---|---|---|
| Guest entry | "Get started" makes a guest without a password; no Google button | `guest-auth.cjs`, live check |
| Guest entry | The guest stays signed in after a reload / restart | `guest-auth.cjs` |
| Guest entry | Signing out warns first; returning users find email sign-in | `guest-auth.cjs` |
| Guest entry | Guest A cannot read or write guest B | rules tests |
| Onboarding | Skip profile gives general targets; full profile gives exact targets | `guest-auth.cjs`, `web-app.cjs`, `calculators.test.ts` |
| Targets | BMR (Mifflin-St Jeor), TDEE factors, goal calories with floors, macros, fibre, water | `calculators.test.ts` |
| Food diary | Search (including regional names), add, edit, delete, totals | `web-app.cjs`, live check |
| Food photo scan | Gallery photo: clear error and no made-up items when the AI cannot answer; non-images refused; nothing saved | `qc-scan.cjs` |
| Food photo scan | Database values used for a matched food; AI midpoint labelled as an estimate | `scan.test.ts` |
| Barcode | Daily limit, lookup through the server | `functions/test` |
| Water, weight, sleep | Log and show with the source label | `web-app.cjs`, `health.cjs` |
| Steps | Manual entry labelled "Manual"; one source per day, never summed | `health.cjs`, `steps.test.ts` |
| Steps sync | Device-shaped records appear on the web within a minute | `sync.cjs` |
| Heart rate | Zones, HRV against own baseline, sources never summed | `heart.test.ts`, `sync.cjs` |
| Duplicate wearable data | Re-sync updates the same record (stable ids); sleep segments not double counted | `healthSync.test.ts` |
| Workouts | Interval timer runs, survives reload, pause and resume, finish, saved as "Estimated" | `timer.cjs` |
| Walks (GPS) | 20 min walk with a 5 min pause and the app reopened; 30 min with another tab in front | `qc-walks.cjs` |
| Walks (GPS) | Bad GPS fixes rejected; distance and pace | `route.test.ts`, `route-gps.cjs` |
| Exercise library | Search by regional name, filters, personal bests | `exercises.cjs`, `personalBests.test.ts` |
| Yoga | Suggestions, safety check, advanced warning, guided player survives reload | `yoga.cjs`, `yoga.test.ts` |
| Glucose | Manual reading saved and labelled; own target; urgent-care guidance for a very low reading; mmol/L | `care.cjs`, `glucose-medication.test.ts`, live check |
| Medicines | Added exactly as prescribed; dose marked taken; adherence; PDF; reminder switch | `care.cjs`, `reminders.test.ts` |
| Notification permission | Asked in context, FitMe's explanation first, "Not now" works | `care.cjs` |
| Meal plan | 7 days from recipes for the diet; disclaimer; swap; save; log a meal | `plans.cjs`, `plans-engine.test.ts`, live check |
| Fitness plan | Health limits applied; clinician note; 4 weeks; start opens the timer | `plans.cjs`, live check |
| Reports | Weekly PDF preview and download | `features-21.cjs`, `report.test.ts` |
| Progress photos | Upload, timeline, compare, blur | `features-21.cjs` |
| Languages | Switch to Kannada and back; Arabic right-to-left; no clipped text at phone size | live check, `responsive-journey.cjs` |
| Settings: export | JSON and CSV export of all own data | `offboarding.cjs`, live check |
| Settings: delete account | Everything deleted, guest removed | `offboarding.cjs`, live check |
| Care team | Admin assigns, user consents, staff see only allowed records, every view logged, consent off stops access | `care-team.cjs`, `careTeam.test.ts`, rules tests |
| Admin roles | Each role opens only its sections; server refuses others | `admin-v4.cjs`, `policy.test.ts`, `functions/test` |
| Plans and prices | Local currency; strike-through only with an offer end date; trial once | `billing.test.ts`, `plans.cjs`, `features-21.cjs` |
| Website | Pages, navbar, download states, no horizontal scroll | `site-crawl.cjs`, `download-states.cjs` |
| Layout | 6 device sizes, no horizontal scroll at 360 to 1920 px | `devices-flow.cjs`, `layout-guard.test.ts` |
| Keyboard and screen reader basics | Tab order, focus visible, labels | `a11y-keyboard.cjs` |
| Offline | App shell opens offline; writes sync later (Firestore cache) | `pwa-check.cjs`, `sw-update.cjs` |

## 3. The CI end-to-end chain (each push, 3 browser engines)

`web-app`, `guest-auth`, `features-21`, `timer`, `exercises`, `yoga`, `health`, `care`, `plans`, `offboarding`,
`care-team`, `qc-walks`, and from Phase 10 `qc-scan`.

## 4. Rules for passing

- A pull request is merged only when every check is green.
- A failed test is fixed at the cause. Tests are never skipped or weakened to get green.
- "DEVICE VERIFIED" is used only after a real phone or watch test written in `FITME_DEVICE_TEST_REPORT.md`.
