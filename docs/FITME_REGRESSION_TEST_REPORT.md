# FitMe regression test report

## Verified Pass — 29 December 2026 (`feat/master-2.14-qa`)

| Existing Area Checked | Verification | Outcome |
|---|---|---|
| Shared policy & domain mirrors (`policy`, `access`, `billing`, `appConfig`) | `config-mirror.test.ts` (`7`), `billing-mirror.test.ts` (`1`), `policy.test.ts` (`8`) | PASS — zero mirror drift or broken rules |
| Locale parity & zero-emoji / zero-sparkle guards | `keys.test.ts`, `locales.test.ts`, `no-sparkles.test.ts` | PASS — all 12 languages valid (`en/te/ta/hi/kn/ml` updated cleanly) |
| Legacy `/health/water` & `/water` routing | `appPaths.test.ts` (`4`), `App.tsx` `<Navigate to="/water" replace />`, Playwright Chrome check | PASS — old `/water` & `/health/water` paths resolve cleanly to `/app/water` |
| Calorie energy & dual ring math (`caloriesLeft`, `burnedFor`, `activeEnergyGoal`) | `energy.test.ts` (`7`), `CalorieRing.test.tsx` (`3`) | PASS — active burned outer green, consumed inner semantic red, center deficit unchanged |
| Food search & multilingual Indian regional dishes | `foodSearch.test.ts` (`123`), `food-fold-mirror.test.ts` (`22`), `FoodIndex` 15-query check | PASS — no regression |
| Cloud Functions build, billing, points, food modules | `functions` lint + tsc + `vitest` (`19` files, `219` tests) | PASS — no regression |

---

23 December 2026. Question: did anything that worked in 2.13.0 stop working?

## Method

1. The full existing suites were run before the first change and after the last one.
2. Every older browser run-through was run again on the finished branch.
3. Each fix was followed by the check that had found the fault and by its neighbours.

## Result

| Area that existed before | Check | Result |
|---|---|---|
| Sign-in, guest handling, session after reload | `guest-auth.cjs` 7 of 7; 39 sign-in unit tests | No regression. Tests now pass the new language screen first |
| Onboarding | Helpers used by every script | No regression |
| Home | `web-app.cjs` at 5 sizes; axe | One regression introduced and removed in this work (D-12) |
| Food logging, search, history, voice text, heart labels | `food-log.cjs` 9 of 9 | No regression |
| Water, weight, sleep, steps | `health.cjs`, `engage.cjs`, `journeys.cjs` | No regression |
| Workouts, timer, GPS walks, exercises, yoga | `timer`, `exercises`, `yoga`, `qc-walks` | No regression |
| Blood sugar and medicines | `care.cjs` 6 of 6 | No regression |
| Plans and prices | `plans.cjs` 5 of 5 | No regression; one dead button removed |
| Export and account deletion | `offboarding.cjs` 4 of 4; integration test | No regression; points added to the in-app export |
| Care team and admin | `care-team.cjs`; integration tests | No regression (admin screens not re-tested by hand) |
| Photo scan failure path | `qc-scan.cjs` | No regression |
| Security rules | 86 of 86 | No rule loosened |
| Speed | 3 measured runs each | Same |

## Changes to shared pieces and why they are safe

| Shared piece | Change | Check |
|---|---|---|
| `Button` | `max-w-full`; small size gets an invisible larger tap area | 12 component tests; all browser run-throughs; five-language overflow check |
| `Sheet` | Registers with the Back handler while open | Component tests; emulator |
| `ProgressRing` | Optional inner ring | Existing rings unchanged when the option is not used; axe |
| `records.ts` | After saving: ask for points, send a count event | 480 unit tests; `engage.cjs`; offline journey (no points request while offline) |
| `i18n.ts` | "Language chosen" flag and event | Sign-in tests, language tests |
| Firestore rules | Two additions | Rules tests |
| e2e helpers and release gate `render-check.cjs` | Accept the language screen | `guest-auth`, `web-app` and the others pass |

## Residual risk

- `render-check.cjs` is the gate before and after a website release. Its change (accept either the language screen or the sign-in screen) was not run against a built site here; the first pull request preview will run it.
- The Android release scripts were tried on a local Android 16 emulator, not on the CI emulators they are written for.
- The button robot's final pass was started after the last code change; its date and numbers are in `FITME_UI_ELEMENT_AND_BUTTON_AUDIT.md`.
