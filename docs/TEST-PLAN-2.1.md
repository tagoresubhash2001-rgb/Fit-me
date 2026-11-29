# FitMe 2.1 test plan

Every case has an ID, the steps and the expected result. "Auto" says which automated test covers it; "Manual" cases need a real phone or a human (results in `docs/TEST-RESULTS-2.1.md`).
Environments: release APK on Android emulators API 34 and API 29 (Google APIs), Chromium, Firefox and WebKit at 360, 390, 768, 1024 and 1440 px, and the live site https://fit-me1.web.app.

## P. Cashfree-ready website

| ID | Steps | Expected | Auto |
|---|---|---|---|
| P1 | Open /pricing without JavaScript | Free, Premium and Pro with INR prices for monthly, 3 months and yearly, tax note, renewal text, full comparison table, footer links | live curl check, `e2e/site-crawl.cjs` |
| P2 | Open /pricing with JavaScript, switch periods and market | Prices from appConfig/pricing, India first, savings shown, no hard-coded prices | `e2e/features-21.cjs` |
| P3 | Open /contact | Legal name, address, phone, email, hours, response time (and GSTIN when set) from Admin; contact form works | crawl, live curl |
| P4 | Admin > Settings with address, phone or email empty | Red warning "Business details are incomplete" | manual |
| P5 | Open /terms and /refund | Titles "Terms and Conditions" and "Refunds and Cancellations Policy"; sections from the brief; readable without JavaScript | live curl |
| P6 | Open /privacy | Payments section names Cashfree and lists what FitMe stores | live curl |
| P7 | Footer on every page | Pricing, Contact Us, Terms and Conditions, Refunds and Cancellations Policy, Privacy Policy, Delete account | crawl |
| P8 | sitemap.xml | Lists /pricing, /contact, /terms, /refund, /privacy | build |

## Q. Website-only purchases

| ID | Steps | Expected | Auto |
|---|---|---|---|
| Q1 | APK and web app Plans screen | Plan names and features only, no price or currency anywhere | `src/test/no-prices.test.ts`, `PlansScreen.test.tsx`, e2e |
| Q2 | Tap Upgrade to Pro in the APK | /pricing opens in the browser, signed in with a one-time link | manual (phone) |
| Q3 | One-time link used twice or after 5 minutes | Second use refused; website asks to sign in | unit (server), manual |
| Q4 | Choose Pro on /pricing while signed out | Sign-in in /app, then back to the checkout summary | e2e (signed in), manual |
| Q5 | Checkout summary | Plan, period, INR price, tax, end date, renewal and cancel text, coupon field, Pay button | e2e |
| Q6 | Pay with a Cashfree sandbox card / UPI | Return page "Payment received"; entitlement written; payments/cf_<order>; inbox + push "Your FitMe Pro is active" | blocked until sandbox keys are saved |
| Q7 | Payment fails or user closes the page | "The payment did not go through" with Try again; nothing granted | blocked (sandbox keys) |
| Q8 | Webhook arrives before or after the return page, or twice | Plan granted once | `fulfilCashfreeOrder` idempotent, unit tests |
| Q9 | Webhook with a wrong signature | 401, nothing granted | `functions/test/billing.test.ts` |
| Q10 | Buy again before the period ends | New period starts after the current one | unit (`periodStart`) |
| Q11 | Cancel on the account page | Status cancelled, access until the end date | manual (needs a paid test order) |
| Q12 | App open while paying on the website | Plan unlocks within seconds, toast "Pro is now active" | manual (needs sandbox) |
| Q13 | Users write their own entitlement, order, payment or link | Refused | `tests/rules` |
| Q14 | Admin > Finance > Website checkout | Test / Live; Live disabled until live keys exist | manual |

## R. Update notifications

| ID | Steps | Expected | Auto |
|---|---|---|---|
| R1 | Deploy while a tab is open | "A new version of FitMe is available" with Update now and Later | deploy render check (service worker), manual |
| R2 | Later | Hidden for an hour in this visit; a new visit asks again | manual |
| R3 | Update now with unsaved text | Warning, then Update anyway | manual |
| R4 | APK below the latest release | Update dialog with release notes; checked on start, resume and every 6 h | manual (2.0.2 on a phone) |
| R5 | Publish a release with Notify users | One push per device (topic or direct), inbox message for everyone, sent once | release workflow `--notify` |
| R6 | Admin > Releases | Users per app version | manual |

## A. Sign-in and account

| ID | Steps | Expected | Auto |
|---|---|---|---|
| A1 | Release key fingerprints | SHA-1/SHA-256 registered on the fit-me1 Android app; google-services.json has an OAuth client for the key | release workflow step |
| A2 | Email sign-up, sign-in, wrong password, reset | Works; friendly messages; reset email arrives | emulator smoke, web e2e, manual (email inbox) |
| A3 | Google sign-in on APK and web | Signs in | manual (real Google account) |
| A4 | Phone OTP with a test number | Signs in | blocked (test number must be added in the console) |
| A5 | Session after restart and reboot | Still signed in | emulator smoke and features21 |
| A6 | Same email, second method | Linked after signing in the first way | unit-level code review, manual |
| A7 | Deactivated account | "This account has been turned off" message | existing error mapping |
| A8 | Delete account and export | Firestore, Storage (photos) and Auth removed; export has photo links | rules + existing function, manual |

## B. Logging and planner

| ID | Steps | Expected | Auto |
|---|---|---|---|
| B1 | Food, water, health, workouts, settings flows | Save, show again, sign out | `e2e/web-app.cjs` (3 browsers x 5 widths) |
| B2 | Phone to web and web to phone sync | Under a minute | `e2e/sync.cjs` |
| B3 | Planner: add, repeat weekly, mark done, undo | Saved in users/{uid}/schedule, visible after reload | `e2e/features-21.cjs`, `planner.test.ts` |
| B4 | Missed planned items | Listed with a suggested day; moved only when tapped | `planner.test.ts`, manual |
| B5 | Just after midnight in the user's zone | "Today" is the new local day | `reminders.test.ts` |

## C. Reminders and notifications

| ID | Steps | Expected | Auto |
|---|---|---|---|
| C1 | Smart defaults from the profile | Water spread between wake and sleep, meals, workout, bedtime 30 min before sleep, weekly weigh-in, summary | `reminders.test.ts` |
| C2 | Settings > Notifications changes | Saved in Firestore, same on every device | `e2e/features-21.cjs` |
| C3 | Notification permission | Explanation card, then the system prompt (Android 13+); path to settings if denied | features21 (API 34) |
| C4 | Reminders on the device | Scheduled with AlarmManager; restored after reboot | features21 |
| C5 | Water reminder fires; Add 250 ml | Water saved without opening the app | features21 |
| C6 | Water target reached | No more water reminders that day | `reminders.test.ts` |
| C7 | Quiet hours, time-zone change | No reminders in quiet hours; same local times in the new zone | `reminders.test.ts` |
| C8 | Snooze, meal tap, planner Done | Snooze shows it again in 30 min; meal opens the food log; Done marks the task | manual |
| C9 | Channels | Reminders, Coach, Account and updates, Live activity, names in the phone's language | manual (system settings) |
| C10 | Web | Browser push registration; reminders while the tab is open; note that phones are more reliable | manual |

## D–G. New features

| ID | Steps | Expected | Auto |
|---|---|---|---|
| D1 | Start a workout | Ongoing notification with timer; Pause / Resume / Stop work from it; Nova Bar pill agrees | features21, `e2e/features-21.cjs` (pill) |
| D2 | GPS workout | One notification with timer and distance | manual (outdoor) |
| E1 | Add a progress photo, blur, compare, delete with undo | Owner-only Storage, blurred by default | `e2e/features-21.cjs`, rules tests |
| E2 | Screenshot on the photos screen (Android) | Blocked | manual |
| F1 | Weekly report: preview, download, share | Two pages, real PDF, user's language | `e2e/features-21.cjs` |
| G1 | Voice question to Jai in Chrome and the APK | Live transcript, user sends, reply can be read aloud | manual (microphone) |
| I1 | AI hub generators | Draft, preview, Add to my plan | manual (needs the deployed function and Gemini) |

## H. Performance

| ID | Steps | Expected | Auto |
|---|---|---|---|
| H1 | Cold start, median of 5, 2.0.2 vs 2.1.0 | Under 3 s | `e2e/android/coldstart.sh` in the release workflow |
| H2 | Lighthouse on /, /pricing, /app | Performance 90+ | manual run |

## Automated suites

App lint and unit tests, rules tests (emulator), Functions lint and tests, Playwright web e2e and 2.1 features e2e (CI, three browsers), Android emulator tests (release workflow), website crawl.
