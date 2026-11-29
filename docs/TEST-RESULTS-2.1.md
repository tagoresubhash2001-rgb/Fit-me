# FitMe 2.1 test results

Date: 29 November 2026. Cases from `docs/TEST-PLAN-2.1.md`. Builds: web from `90fc92f` (live on https://fit-me1.web.app), Android 2.1.0 (versionCode 203) from the release workflow.
Screenshots: `docs/screenshots/release-2.1/` (web) and the release run's artifacts `emulator-screenshots-api34` and `emulator-screenshots-api29` (Android).

**Pass** = ran and worked. **Fail** = ran and did not work. **Blocked** = needs something only the owner can do (named). **Manual** = needs a real phone or a person, not run here.

## Automated suites

| Suite | Result |
|---|---|
| App lint (tsc + ESLint) | Pass |
| App unit and component tests (Vitest) | Pass, 215 tests |
| Security Rules tests (emulator) | Pass, 61 tests (51 Firestore, 10 Storage) |
| Functions lint and tests | Pass, 88 tests |
| Price scan (`src/test/no-prices.test.ts`): no price or currency in app code outside the website | Pass |
| No sparkle / star icons (`src/test/no-sparkles.test.ts`) | Pass |
| Web e2e `e2e/web-app.cjs` in Chromium, Firefox, WebKit at 5 widths (CI) | Pass (CI runs 84 and 85) |
| 2.1 features e2e `e2e/features-21.cjs` on the Emulator Suite, 9 steps (also in CI, 3 browsers) | Pass, 9 of 9 |
| Website crawl `e2e/site-crawl.cjs` on the live site: 12 pages x 5 widths, 29 links | Pass |
| Android emulator: smoke, upgrade over 2.0.2, cold start, 2.1 features (API 34) | See "Android" below |
| Android emulator API 29 (WebView 74) | See "Android" below |

## P. Cashfree-ready website

| ID | Result | Evidence |
|---|---|---|
| P1 | Pass | Live `curl https://fit-me1.web.app/pricing` (no JavaScript): Free, Premium, Pro with INR prices for every period, tax note, renewal text, comparison table, footer links |
| P2 | Pass | `web-pricing.png`; e2e step "/pricing shows INR prices"; prices come from `appConfig/pricing` and are embedded at build time, then refreshed |
| P3 | Pass | Live /contact shows legal name, address, phone, email, hours, response time from Admin settings |
| P4 | Pass (code + unit) | `businessComplete()` drives the red warning in Admin > Settings |
| P5 | Pass | Live /terms and /refund titles and sections, readable without JavaScript |
| P6 | Pass | Live /privacy payments section names Cashfree |
| P7 | Pass | Crawl checks every footer link on every page |
| P8 | Pass | `dist/sitemap.xml` lists /pricing, /contact, /terms, /refund, /privacy |

## Q. Website-only purchases

| ID | Result | Evidence |
|---|---|---|
| Q1 | Pass | `no-prices.test.ts`, `PlansScreen.test.tsx`, `web-plans-no-prices.png` |
| Q2 | Manual | Needs a phone with Chrome; code path `openOnWebsite` (Custom Tab, one-time link) |
| Q3 | Pass (server code) / Manual | Link is single use and lasts 5 minutes (`webLinks/{id}`); creating a signed-in link needs the Token Creator role (see blockers), otherwise the website asks the user to sign in |
| Q4 | Pass | e2e signs in, then /pricing; `/app?next=/pricing` returns to checkout |
| Q5 | Pass | `web-checkout-summary.png`: plan, period, INR price, tax, end date, renewal and cancel text, coupon, Pay |
| Q6 | Blocked | Cashfree sandbox keys are not saved yet (Admin > Integrations) |
| Q7 | Blocked | Same as Q6 |
| Q8 | Pass | `fulfilCashfreeOrder` is idempotent (unit tests) |
| Q9 | Pass | `functions/test/billing.test.ts` wrong signature returns 401 |
| Q10 | Pass | Unit test for `periodStart` (new period starts after the current one) |
| Q11 | Blocked | Needs a paid sandbox order |
| Q12 | Blocked | Needs a sandbox payment; the app listens to `entitlements/{uid}` and shows "Pro is now active" |
| Q13 | Pass | Rules tests: entitlements, orders, payments, webLinks have no client writes |
| Q14 | Pass (code) | Live mode stays disabled until live keys exist (`finance.billingSettings`) |

## R. Update notifications

| ID | Result | Evidence |
|---|---|---|
| R1 | Pass | Deploy workflow's live render check (service worker update) passes; prompt in `UpdatePrompt.tsx` |
| R2 | Pass (code) | "Later" hides it for one hour in this visit (sessionStorage) |
| R3 | Pass (code) | Unsaved text: warning, then "Update anyway" |
| R4 | Manual | Needs 2.0.2 on a real phone; checks on start, resume and every 6 hours |
| R5 | See Android | Release workflow `--notify`: one push per device, inbox message, sent once (id `release-android-203`) |
| R6 | Pass (code) | Admin > Releases lists users per app version (`releases.versions`) |

## A. Sign-in

| ID | Result | Evidence |
|---|---|---|
| A1 | Pass | Release workflow registers the upload key fingerprints and refreshes `google-services.json` |
| A2 | Pass (API 34) | Emulator email sign-up and sign-in; reset email needs an inbox (manual) |
| A3 | Manual | Real Google account on a phone |
| A4 | Blocked | Phone test number must be added in the Firebase console |
| A5 | Pass (API 34) | "session kept after restart" |
| A6 | Manual | Code: `withLinking` links the second method after the first sign-in |
| A7 | Pass | Existing error mapping |
| A8 | Pass (rules + code) | Photos are under `users/{uid}/` and removed by `deleteAccount`; export has signed photo links |

## B. Logging and planner

| ID | Result | Evidence |
|---|---|---|
| B1 | Pass | `e2e/web-app.cjs` in 3 browsers x 5 widths (CI) |
| B2 | Pass | `e2e/sync.cjs` (earlier run: 3.5 s web to phone, 0.9 s back) |
| B3 | Pass | e2e "planner: plan an item that repeats weekly and mark it done", `web-planner.png` |
| B4 | Pass | `planner.test.ts` (missed items moved only when the user taps) |
| B5 | Pass | `reminders.test.ts` midnight and time-zone cases |
| B6 (new) | Pass | Barcode: e2e types a barcode, finds the packaged food, logs it; an unknown code shows "No food with full nutrition values" and "Add it yourself" (`web-barcode.png`); 3 unit tests for the mapping |
| B7 (new) | Pass | Home "Today's schedule" shows "1 of 1 done" after the planner step (`web-home-today-plan.png`) |

## C to I

| ID | Result | Evidence |
|---|---|---|
| C1, C6, C7 | Pass | `src/domain/reminders.ts` tests (defaults from the profile, water target reached, quiet hours, zones) |
| C2 | Pass | e2e "reminder settings save and follow the account", `web-reminders.png` |
| C3, C4, C5 | See Android | features21 on API 34 |
| C8, C9, C10 | Manual | Real phone and browser |
| D1 | See Android; web Pass | e2e "Nova Bar shows a running workout with pause", `web-nova-bar.png` |
| D2 | Manual | Outdoor GPS walk |
| E1 | Pass | e2e "progress photos: upload, timeline, blur, compare", `web-progress-photos.png`; rules tests |
| E2 | Manual | FLAG_SECURE is set on the photos screen |
| F1 | Pass | e2e downloads a real PDF (`sample-weekly-report.pdf`), `web-report-preview.png` |
| G1 | Manual | Needs a microphone |
| I1 | Pass (deployed) / Manual | `aiGenerate` is live (answers "sign_in_required" without a user); a real generation needs a signed-in Pro user |

## H. Performance

| Measure | 2.0.2 | 2.1.0 |
|---|---|---|
| Android cold start, API 34 emulator, median of 5 (first frame) | 1552 ms | 861 ms |
| Android cold start, API 29 emulator (WebView 74) | 898 ms | not comparable (2.1.0 shows the WebView update screen) |
| Lighthouse mobile, live `/` (perf / a11y / best practices / SEO) | not measured at 2.0.2 | 99 / 99 / 100 / 100 |
| Lighthouse mobile, live `/pricing` | 80 / 100 / 96 / 100, layout shift 0.327 | 98 / 100 / 96 / 100, layout shift 0.018 |
| Lighthouse mobile, live `/app` | 90 / 100 / 96 / 66 | 88 / 100 / 96 / 66 (SEO 66 on purpose: the app area is `noindex`) |

## Android (release workflow)

Filled in from the release run below.
