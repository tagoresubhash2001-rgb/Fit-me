# FitMe product review: final report

23 December 2026. Written in plain language for the owner. Details and proof are in the 29 reports in the `docs` folder; each section names the one to open.

**Where things stand:** all work is on this Mac, on a separate branch called `feature/product-review`. Nothing was pushed to GitHub, nothing was put on the live website, no Android app was published, and no live data or live setting was read or changed. The live version is still 2.13.0.

## A. Overall status

| | Count |
|---|---|
| Required features looked at | 27 |
| Working (some proven only in the browser or on the Android emulator) | 20 |
| Correct in the code but not yet live | 1 (accurate nutrition: the live food list still needs its update) |
| Partly done | 6 (complete profile, health information, full translation, future rewards, real watch sync, real-phone compatibility) |
| Not done at all | 0 of the 27. Three smaller parts were not built: a health-conditions field, exchanging points for rewards, a weekly reflection |
| Faults found | 14 |
| Faults fixed and re-checked | 14 |
| Open items | 13 (1 serious and older: the live food list; the rest medium or small) |
| Automatic tests passed | 821 (480 app, 219 server, 86 security rules, 36 app-with-server) |
| Automatic tests failed | 0 |
| Browser run-throughs passed | 16 of 16 scripts |
| Android emulator run-through | 6 of 6 |
| User journeys | 22 pass, 5 partly checked, 3 blocked (they need a real phone or watch) |
| Hands-on test cases | 32 pass, 4 blocked, 1 not done |

Report: `FITME_IMPLEMENTATION_SUMMARY.md`.

### What is new for a user

1. **Language first.** A new phone or browser first shows "Choose your language", with each language written in its own letters. The screen changes language the moment one is tapped.
2. **Notifications.** The bell is always there. It keeps messages from FitMe and the reminders the phone showed, so they can be found again.
3. **FitMe Points.** A small thank-you for logging a meal, reaching the water or step goal, logging sleep, doing a workout, and for a steady week (5 days out of 7). Points cannot be bought and are never taken away. Only the server can give points.
4. **Two rings on the calorie card.** Food outside, activity inside.
5. **Home order on phones.** Today's calories come first; account notices follow.
6. **Settings.** "Your profile is 44% complete" with what is missing, and "Your data": what FitMe keeps, with real counts, and who can see it.
7. **Languages.** Telugu, Tamil and Hindi now cover 83% of the app (was 59%). Kannada and Malayalam cover 64% (was 14%).
8. **Android.** The phone's Back button now closes an open panel first.

## B. Screens and buttons

| | Count |
|---|---|
| Screens in the member app | 24 (21 gone through button by button) |
| Buttons, links, switches and fields listed | 583 |
| Pressed one at a time by the robot, with a visible result | 245 |
| Doubted by the robot, then pressed by hand: all work, or are the tab already selected | 52 |
| Fields and sign-out or delete buttons, covered by other run-throughs | 43 |
| The same header and bottom-bar buttons repeated on other screens | 230 |
| Switched off in the tested state (for example Save with nothing typed) | 13 |
| Buttons that did nothing | 1 ("See plans" on the Plans screen). Fixed |
| Broken paths between screens | 0 found |
| Buttons without a spoken name | 0 |
| Accessibility faults | 1, found on the calorie card after my own change, fixed. The automatic check now reports none |
| Language faults | English shown in place of the chosen language on many screens (fixed for the main screens); the Tamil Food screen was wider than the phone (fixed) |

Reports: `FITME_UI_ELEMENT_AND_BUTTON_AUDIT.md`, `FITME_ACCESSIBILITY_AUDIT.md`, `FITME_LOCALIZATION_ARCHITECTURE.md`.

## C. Engineering

| | |
|---|---|
| Files changed | 70 code, test and settings files; 29 reports; preview pictures |
| New parts of the app | Language screen, notification list, points tile and sheet, Your data card, Back button handler, usage counting |
| Shared pieces changed | Button, sheet, progress ring |
| Server | One new action inside an existing function (it gives points). No new function |
| Database | One new private list per user for points. One rule widened so the app can keep reminders it showed. Nothing moved or deleted |
| Security rules | Two additions, nothing loosened |
| Added or removed software packages | None |
| Android and iPhone project files, release workflows | Not touched |
| Speed | Measured three times against the live version: the same |

Reports: `FITME_DATABASE_CHANGE_REGISTER.md`, `FITME_PERFORMANCE_AUDIT.md`.

## D. Quality

| Check | Result |
|---|---|
| Hands-on | 32 of 37 cases pass; the others need a phone, a watch, a microphone or the photo AI |
| Automatic | 821 pass, 0 fail |
| Nothing older broke | All older run-throughs pass again |
| Security | 11 cheating attempts tried (reading another user's points, writing own points, faking a FitMe message and others): all refused |
| Speed | Same as live |
| Devices | Chrome at five screen widths; Android 16 emulator. No real phone, no iPhone, no other browsers on this Mac |

Known limits: translations are mine and have not been read by native speakers; reminder history on a real phone was not tried; the usage counting has not been seen arriving in the live console.

Reports: `FITME_MANUAL_TEST_CASES.md`, `FITME_AUTOMATED_TEST_REPORT.md`, `FITME_REGRESSION_TEST_REPORT.md`, `FITME_SECURITY_AND_PRIVACY_AUDIT.md`.

## E. Proof for the main claims

| Claim | Test | What was done | Result | Where |
|---|---|---|---|---|
| Language is chosen first | M-01 to M-04 | Opened the app new, with the phone set to Telugu; tapped Tamil; continued; reloaded. Same on the Android emulator | Telugu preselected, Tamil heading at once, not asked again | `docs/screenshots/preview/1-choose-language.png`; `LanguageFirst.test.tsx` |
| Points cannot be faked | M-15 | Sent a request for 99,999 points with the user's own sign-in | Refused; balance stayed 5 | `e2e/engage.cjs`; rules tests |
| Points are paid once | integration test | Two requests at the same moment | Paid once | `tests/integration/callables.test.ts` |
| The bell keeps notifications | M-09 to M-12 | Empty state; a message and a reminder; reload; delete; clear all | As expected | `docs/screenshots/preview/4-notifications.png` |
| Five languages fit a small phone | M-24 | Chose each language, opened five screens at 360 px | No sideways scrolling; no English left on Home, Food, Water, Heart in Telugu, Tamil, Hindi | `docs/screenshots/journeys` |
| No internet does not lose data | M-20 | Went offline, added water, went online | Shown at once; saved after reconnecting | `e2e/journeys.cjs` |
| The Back button works on Android | M-25 | Pressed Back with a panel open, on a second screen, on the first screen | Panel closed; previous screen; app to the background | Android emulator run |
| Every button does something | Button audit | 583 controls on 21 screens | 1 dead button, fixed | `docs/ui-audit.json` |

## F. What is still open

| # | Problem | How serious | Cause | Effect | Needs | Next step |
|---|---|---|---|---|---|---|
| 1 | The live food list still shows 0 g carbohydrate for up to 4,944 foods and lacks 76 regional dishes | High | The food update is a separate step, not part of a release | Wrong numbers for people who count carbohydrate | Your GitHub permission step, then your yes after a trial run | Backup, trial run, show numbers |
| 2 | Yoga and the plan builder are still English in Telugu, Tamil and Hindi; Kannada and Malayalam still miss about 870 texts | Medium | Amount of text | English in those screens | More translation | Continue |
| 3 | No native speaker has read the translations | Medium | - | Possible wrong words, medical texts included | A reader for each language | Before a wide launch |
| 4 | No real phone, watch, microphone or photo AI test | Medium | No hardware here | Unknown behaviour on devices | Your phone and watch | Test after a release to a preview or the app |
| 5 | "Free plan", "Upgrade" and "Pro" are still shown, although your brief says everything is free | Your decision | A live switch ("Free Launch") and the plan screens | Mixed message | Your decision | Tell me and I hide them |
| 6 | The detailed requirements for the 27 features were not in your message | - | Only titles arrived | I built from the titles | The detailed text | Send it and I compare |
| 7 | The chat button can cover the lowest switch at the right edge | Small | Floating button | A small scroll is needed | Design choice | - |
| 8 | In a computer browser the reminders card says "phone settings" | Small | One text for all devices | Slightly wrong word | - | - |
| 9 | Nine tiles on Home leave one empty place | Small | Added tile | Looks | Design choice | - |
| 10 | Points stay behind if an account is deleted while the server cannot be reached | Small | The app may not delete points | Leftover point records, no health values | Small server job | - |
| 11 | Rewards for points, weekly reflection, a health-conditions field | Not built | Need your decisions | - | Decisions | - |
| 12 | Known notices in Firebase software packages | Medium, older | Packages | Unchanged | An update round | Later |

Full list: `FITME_BUG_AND_DEFECT_REGISTER.md`. Release steps and the way back: `FITME_RELEASE_READINESS.md`.
