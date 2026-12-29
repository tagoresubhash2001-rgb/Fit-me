# FitMe automated test report

## Verified Run — 29 December 2026 (`feat/master-2.14-qa`)

| Suite | Command | Result | Scope / Notes |
|---|---|---|---|
| Frontend typecheck & lint | `npm run lint` (`tsc --noEmit && eslint src`) | PASS (`0`) | Clean across all source and test files |
| App unit & component tests | `npm test` (`vitest run`) | PASS (`77` files, `488` tests) | Includes `CalorieRing`, `WaterAndHealth`, `InboxButton`, `PricingPageFreeLaunch`, `keys.test.ts`, `locales.test.ts`, `config-mirror.test.ts`, `no-sparkles.test.ts`, `layout-guard.test.ts` |
| Cloud Functions lint, build & tests | `npm --prefix functions run lint && build && test` | PASS (`19` files, `219` tests) | Full server compile & unit verification |
| Production build & static prerender | `npm run build` | PASS (`0`) | `dist/sw.js` + `12` prerendered website pages + `app-shell.html` + `404.html` + `sitemap.xml` |
| Regional food search script (EN/TE/TA) | `npx tsx` (`FoodIndex` over `legacyCuratedFoods` + `dishFoods(INGREDIENTS)`) | PASS (`15/15`) | Exact & disambiguated matches for `Pappu`, `Tomato Pappu`, `Palakura Pappu`, `Tomato Pachadi`, `Aloo Curry`, `Aloo Fry`, `Tomato Potato Curry`, `Munakkaya Tomato` in EN/TE/TA |
| Headless Chrome verification (`dist/`) | Node HTTP static server + Playwright Chromium (`390x844`, `1280x800`) | PASS (`0` errors) | Verified all 11 site routes, `/pricing` zero Cashfree controls & static HTML free banner, `LanguageFirst` across 6 scripts (`EN/TE/TA/HI/KN/ML`), `/water` -> `/app/water` redirect |
| Rules & Functions emulators | `npm run test:rules` / `test:integration` | BLOCKED (Host JDK) | Windows host only has OpenJDK `17.0.21`; Firebase emulators require JDK 21 |
| Android Capacitor 8 APK build & device QA | Gradle / APK install | BLOCKED (Host JDK & Hardware) | Missing JDK 21 + physical Android device for live Google/Phone OTP & sensor checks |

---

23 December 2026, on the owner's Mac. Branch `feature/product-review`. The project's existing test tools were used; no new framework was added. Browser tests ran in the installed Google Chrome against the Firebase emulators (project `demo-fitmeai`), never against production.

| Suite | Command | 2.13.0 | This branch | Result |
|---|---|---|---|---|
| App unit and component tests | `npm test` | 463 | 480 of 480 | PASS |
| App lint and types | `npm run lint` | clean | clean | PASS |
| Server unit tests | `functions: npm test` | 212 | 219 of 219 | PASS |
| Server lint and types | `functions: npm run lint` | clean | clean | PASS |
| Security rules (fresh emulators) | `npm run test:rules` | 84 | 86 of 86 | PASS |
| Integration, app with functions (fresh emulators) | `npm run test:integration` | 35 | 36 of 36 | PASS |
| Accessibility (axe, 6 sizes and themes) and keyboard-only | `e2e/a11y-keyboard.cjs` | - | no violations; keyboard PASS | PASS |
| Production build of the web app | `vite build` | builds | builds | PASS |

One integration test failed once when it was pointed at emulators that had been running for hours with other data; on fresh emulators, the way the project runs it, all 36 pass.

## New automated tests

| File | Tests | What it proves |
|---|---|---|
| `functions/test/points.test.ts` | 7 | Rules of the points game, weekly rule, week key at the turn of the year |
| `tests/integration/callables.test.ts` (added case) | 1 | Server awards from records, once, even with two claims at once; clients cannot write |
| `tests/rules/firestore.rules.test.ts` (added cases) | 2 | Points and reminder-history rules |
| `src/data/__tests__/points.test.ts` | 1 | The app shows the server's point values |
| `src/domain/__tests__/energy.test.ts` (added) | 3 | Activity goal by source, never invented |
| `src/domain/__tests__/profileStatus.test.ts` | 4 | Profile completeness |
| `src/features/auth/__tests__/LanguageFirst.test.tsx` | 2 | Language screen |
| `src/lib/__tests__/backButton.test.ts` | 3 | Back button order |
| `src/lib/__tests__/track.test.ts` | 4 | Events carry no health or personal data |
| `functions/test/foodSearch.test.ts` (added checks) | 3 checks | Malayalam script |

## Browser run-throughs (Chrome, emulators)

| Script | Result |
|---|---|
| `engage.cjs` (new: notifications and points) | 8 of 8 |
| `journeys.cjs` (new: five languages, profile, offline, goals, sign out and in) | 14 of 14 |
| `food-log.cjs` | 9 of 9 (with the dish list loaded into the test database) |
| `guest-auth.cjs` | 7 of 7 |
| `health.cjs` | 4 of 4 |
| `timer.cjs` | 5 of 5 |
| `exercises.cjs` | 4 of 4 |
| `yoga.cjs` | 6 of 6 |
| `care.cjs` | 6 of 6 |
| `plans.cjs` | 5 of 5 |
| `offboarding.cjs` | 4 of 4 |
| `web-app.cjs` | OK at 1440, 1024, 768, 390, 360 px |
| `features-21.cjs`, `care-team.cjs`, `qc-walks.cjs`, `qc-scan.cjs` | finished without a failure |
| `ui-audit.cjs` (new) | 21 screens; see `FITME_UI_ELEMENT_AND_BUTTON_AUDIT.md` |

## Android 16 emulator (test build that loads this branch)

6 of 6: language screen first and Telugu sign-in; account created; Home with calorie card, bell and Points; water to the goal earns 5 points from the server; notification list and phone Back button; Settings with profile completeness and Your data. The lines added to the Android release scripts were run against this emulator and reach the sign-in screen.

## Not run

| Item | Why |
|---|---|
| Firefox and Safari engines | Not installed here; they run in CI on a pull request |
| Android release tests on CI emulators (API 29 and 34) | Run only when a release is built |
| `sync.cjs`, `perf.cjs` as pass or fail | `perf.cjs` was used for measurements; `sync.cjs` not repeated |
| `devices-flow.cjs` | Known to be out of date (O-10) |
| Visual regression by pixel comparison | The project has no baseline images for it; screenshots of the changed screens were looked at instead (`docs/screenshots/engage`, `docs/screenshots/journeys`) |
| Live site checks | Nothing is deployed |

## Environment notes

- The test database held the 424 FitMe dishes with stand-in nutrition values (100 kcal per 100 g for every ingredient), because the public food datasets are not on this machine. Search and names are real; nutrition numbers in these browser runs are not.
- The button robot's first three runs were discarded because of a fault in the robot itself (D-14).
