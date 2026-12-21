# FitMe test results

21 December 2026, on the owner's Mac with Firebase emulators. No test touched production.

| Suite | Before (`19999a1`) | Now | Status |
|---|---|---|---|
| App unit and component tests | 394 / 394 | 463 / 463 | PASS |
| Server unit tests | 116 / 116 | 212 / 212 | PASS |
| Security rules (emulator) | - | 84 / 84 | PASS |
| Integration, app with functions (emulator) | - | 35 / 35 | PASS |
| Lint and types, app and server | clean | clean | PASS |
| Web production bundle | - | builds | PASS |
| Android test build | - | builds. Gradle 9.5 and Java 25 were used here, not the project's own 8.14 and 21 | PARTIAL |

## Browser run-throughs (Chrome, emulators)

| Script | Result |
|---|---|
| food-log (new) | 9 / 9 |
| health | 4 / 4 |
| qc-scan | 3 / 3 |
| guest-auth | 7 / 7 |
| timer | 5 / 5 |
| exercises | 4 / 4 |
| yoga | 6 / 6 |
| care | 6 / 6 |
| plans | 5 / 5 |
| offboarding | 4 / 4 |
| web-app, features-21, care-team, qc-walks | finished without a failure |
| sync | OK |
| a11y-keyboard | keyboard PASS, axe no violations. One earlier run timed out waiting for the Home screen; the repeat passed |
| **devices-flow** | **FAIL on all 6 sizes.** It waits for the heading "Choose your plan", which is not in the live version either. The script is out of date. Its plans part is covered by `plans`; its later steps did not run |

## Android 16 emulator

Install, sign-up, connect Health Connect, read 76 test records, remove one permission, remove all: PASS. Details: `FITME_HEALTH_CONNECT_AUDIT.md`. This used a
test copy of the app that loads the screens from this Mac.

## Not tested

| Item | Status | Why |
|---|---|---|
| Any real watch, ring or phone | BLOCKED | No hardware |
| iPhone app, Apple Health, step plugin repair | BLOCKED | Needs full Xcode and CocoaPods |
| Real speech into the microphone | BLOCKED | Needs a phone; typed sentences were tested |
| Photo with the real AI | BLOCKED | Needs the AI key; the failure path was tested |
| Firefox and Safari engines | NOT IMPLEMENTED in this round | Run in CI after a push |
| Signed Android release | Not run on purpose | Publishing is not allowed in this task |
| Live site | Not run on purpose | Nothing is deployed |
