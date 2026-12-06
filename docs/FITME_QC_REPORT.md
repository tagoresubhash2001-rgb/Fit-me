# FitMe QC report (Phase 10)

Real runs only, 6 December 2026, app 2.11.0 / 2.12.0. "Browser" means the web app in a phone-sized window
(390 x 844) against the Firebase Emulator Suite, in the Chrome, Firefox and Safari (WebKit) engines on CI unless
noted. "Live" means https://fit-me1.web.app as a brand-new guest. Things that need a real phone or watch are listed
in `FITME_DEVICE_TEST_REPORT.md` with a step-by-step checklist.

## Summary in simple words

- Everything that can be tested without a phone was tested, and it passes.
- Testing found one real bug: if the app was closed during a walk while standing still, the last minutes of walking
  time were lost. It is fixed in 2.11.0 and now tested in all three browser engines.
- The food photo AI cannot run anywhere yet, because Cloud Functions are blocked by billing. The app handles this
  honestly: it shows a clear message and never invents food items.
- Phone-only checks (locked screen, real reminders, Health Connect, watches) are AWAITING HARDWARE VERIFICATION.

## Results

| # | Check | How it was run | Result | Status |
|---|---|---|---|---|
| 1 | Walk 20 min | `e2e/qc-walks.cjs`, fake clock, GPS point every 30 s | Saved as 20 min, 82 kcal labelled Estimated (all 3 engines, CI run for PR #16) | INTEGRATION VERIFIED; phone AWAITING HARDWARE VERIFICATION |
| 2 | Walk 30 min | same | Saved as 30 min, 123 kcal Estimated (all 3 engines) | INTEGRATION VERIFIED; phone AWAITING HARDWARE VERIFICATION |
| 3 | Pause / resume | `qc-walks.cjs` (walk), `timer.cjs` (interval timer) | 5 min paused: the clock does not move; resume continues (all 3 engines) | INTEGRATION VERIFIED |
| 4 | Finish workout | `timer.cjs`, `qc-walks.cjs` | Saved as a workout labelled Estimated (all 3 engines) | INTEGRATION VERIFIED |
| 5 | Lock phone during a workout | Browser stand-in: another tab in front for 30 min (`qc-walks.cjs`) | Time correct when coming back (all 3 engines). A real locked phone uses the Android foreground service, not testable here | AWAITING HARDWARE VERIFICATION |
| 6 | Reopen the app | `qc-walks.cjs` (reload mid-walk), `timer.cjs`, `yoga.cjs`, `plans.cjs` | Walk, timer, yoga session and saved plan come back. **Bug found and fixed:** moving time was saved only on a new GPS point, so closing the app while standing still lost minutes; now saved every 10 s too | INTEGRATION VERIFIED (fix in 2.11.0) |
| 7 | Step sync | `e2e/sync.cjs` (local, Chrome): records written the way the phone's Health Connect sync writes them | Visible on the web app after 3.2 s without reloading | INTEGRATION VERIFIED; Health Connect on a phone AWAITING HARDWARE VERIFICATION |
| 8 | Duplicate wearable data | Unit tests `steps.test.ts`, `heart.test.ts`, `healthSync.test.ts` | Sources never summed (health app over phone over manual); a re-sync updates the same record (stable ids); sleep segments not double counted | INTEGRATION VERIFIED (unit); device AWAITING HARDWARE VERIFICATION |
| 9 | Heart rate sync | `sync.cjs` (heart rate written like the phone sync), `heart.test.ts` | Shown on the web after 3.2 s with its source; zones and HRV maths tested | INTEGRATION VERIFIED; watch AWAITING HARDWARE VERIFICATION |
| 10 | Manual glucose entry | `care.cjs` (all 3 engines) and live 2.10.1 check | Saved as Manual entry; own target marks "In target"; a very low value shows urgent-care guidance; mmol/L shown correctly | QC PASSED (live) |
| 11 | Medication reminder | `care.cjs` (all 3 engines), `reminders.test.ts` | Medicine added exactly as prescribed, dose marked taken, reminder switch saved; reminder ids stable (no duplicates) | INTEGRATION VERIFIED; the alarm ringing on a phone AWAITING HARDWARE VERIFICATION |
| 12 | Food scan (camera) | Needs the AI in Cloud Functions | Cannot run: functions blocked by billing, Gemini key in Secret Manager needs billing | BLOCKED (billing) |
| 13 | Gallery upload | `e2e/qc-scan.cjs` (local, Chrome; in CI from 2.12.0) | Real photo picked from the gallery: "The photo could not be analysed right now. Try again in a moment." and **no** food items; a non-image file: "This photo could not be opened. Try another one."; nothing saved to the diary (3/3 PASS) | INTEGRATION VERIFIED (honest failure); a real AI answer BLOCKED (billing) |
| 14 | AI analysis | `scan.test.ts` (unit) | Database values used when the food is matched; AI numbers only as a labelled estimate | INTEGRATION VERIFIED (unit); live BLOCKED (billing) |
| 15 | Nutrition diary | `web-app.cjs` (3 engines), live 2.10.1 | Search (regional names), add to a meal slot and day totals work; the food diary opens live | QC PASSED (live) |
| 16 | Language switching | Live 2.10.1 (Kannada and back), `responsive-journey.cjs` (en, te, kn, ml, ar at 5 sizes, 300 views) | No clipped text, no sideways scrolling, Arabic right-to-left | QC PASSED (live); native-speaker review NOT STARTED |
| 17 | Notification permission | `care.cjs` (3 engines) | Asked in context the first time a reminder is set, with FitMe's explanation first; "Not now" works | INTEGRATION VERIFIED; Android 13+ prompt AWAITING HARDWARE VERIFICATION |
| 18 | Guest session persistence | `guest-auth.cjs` (3 engines), live checks | Guest stays signed in after a reload; signing out warns first | QC PASSED (web live); Android restart AWAITING HARDWARE VERIFICATION |

## Other checks run in this phase

| Check | Result |
|---|---|
| Unit tests (app) | 298 of 298 pass |
| Functions tests | 113 of 113 pass (new: account deletion covers every per-user server record) |
| Firestore and Storage rules | 82 of 82 pass (emulator) |
| End-to-end chain in Chrome, Firefox and Safari engines | All pass on PR #16 (12 scripts) |
| Android debug build | Pass (CI `android-debug`) |
| Live check 2.10.1 | 14 of 14 pass |
| Secrets scan | No secret keys in the code or the built site |

## Bugs found by QC

| Bug | Fixed in | Test |
|---|---|---|
| Walk time lost when the app closed while no new GPS point had come in | 2.11.0 | `qc-walks.cjs` |
| Server account deletion left support messages, testimonials, diagnostics, AI usage, access and grants records, and private testimonial photos | 2.12.0 | `functions/test/deletion.test.ts` |
