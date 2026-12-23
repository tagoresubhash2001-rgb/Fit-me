# FitMe manual test cases

23 December 2026. "Manual" here means hands-on: the assistant operated the real app step by step in Google Chrome (phone size) and on an Android 16 emulator, looked at the screen or its screenshot, and checked the database. No person with a physical phone took part; those cases are marked BLOCKED. Test data lived only in the Firebase emulators.

Devices: C = Chrome on the Mac, Pixel 7 size (412 x 915) unless a width is given. A = Android 16 emulator (Pixel), test build loading this branch.

| ID | Scenario | Precondition | Steps | Expected | Actual | Device | Evidence | Status |
|---|---|---|---|---|---|---|---|---|
| M-01 | Language first | New browser, phone language Telugu | Open the app | Language screen; Telugu selected; heading in Telugu | As expected: "మీ భాష ఎంచుకోండి" | C | Screenshot looked at; run output | PASS |
| M-02 | Language switches at once | M-01 | Tap Tamil | Heading and button in Tamil | "உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்", "தொடர்" | C | Run output | PASS |
| M-03 | Asked once | M-01 | Continue, reload | Sign-in in Telugu; not asked again | Sign-in buttons in Telugu; no language screen after reload | C | Run output | PASS |
| M-04 | Language first on Android | Fresh install | Start the app | Language screen without anything on top | First run: battery tip covered it (FAIL). After the fix: clean | A | `a1.png` before, `a2.png` after (looked at) | PASS after fix |
| M-05 | Sign-in error in Telugu | Telugu chosen | Sign in with an unknown account | Error in Telugu | "ఇమెయిల్ లేదా పాస్‌వర్డ్ సరిగా లేదు." | C | `docs/screenshots/journeys` (failure shot of an earlier script run, looked at) | PASS |
| M-06 | Home order | New account | Open Home | Calorie card on the first screen | Card starts in the upper 60 % of the screen | A, C | `and-home.png` looked at | PASS |
| M-07 | Dual ring, personal targets | Full onboarding | Open Home | Two rings, legend, goal sentence | Rings and "Inner ring: 600 kcal of exercise a day" | C | Screenshot looked at | PASS |
| M-08 | Single ring, general targets | Skipped onboarding | Open Home | One ring, no goal sentence | One ring | A, C | `and-home.png`; `journeys.cjs` | PASS |
| M-09 | Bell when empty | New account | Tap the bell | Sheet with an explanation | "No notifications yet" and the explanation | C | `docs/screenshots/engage/inbox-empty.png` | PASS |
| M-10 | Bell with items | One message, one reminder in the database | Wait, open, close, reload, open | Dot appears; both listed; dot gone; still listed | As expected | C | `inbox-list.png` | PASS |
| M-11 | Delete and clear | M-10 | Delete one; Clear all; confirm | One removed; nothing deleted before confirming; then empty | Database had 1 item before the confirmation and 0 after | C | `engage.cjs` | PASS |
| M-12 | Reminder settings from the bell | Sheet open | Tap Reminder settings | Settings at Reminders | Opened | C | `engage.cjs` | PASS |
| M-13 | Points start | New account | Open the Points tile | 0, how to earn, "No points yet" | As expected | C | `points-empty.png` | PASS |
| M-14 | Points for the water goal | New account, goal 2,750 ml | Add 250 ml until the goal; add once more | Balance 5 without a reload; still 5 | 5 and 5; ledger has one award | C, A | `points-earned.png`, `and-points.png` | PASS |
| M-15 | Cheating attempt | M-14 | Send a write for 99,999 points with the user's own sign-in | Refused | HTTP 403; balance 5 | C | `engage.cjs` | PASS |
| M-16 | Profile completeness | Skipped onboarding | Open Settings | Percentage, missing items, button opens the edit sheet | "44% complete, 4 of 9 ... date of birth, sex, height, weight, food preference"; sheet opened | C, A | `ps.png` looked at | PASS |
| M-17 | Your data | One water entry | Open Settings | "Weight, water and sleep: 1 record"; sharing state | As expected | C, A | `yd.png` looked at | PASS |
| M-18 | Complete the profile later | M-16 | Fill in birth date, sex, height, weight; save | Targets personal; inner ring appears | As expected | C | `journeys.cjs`, `home-personal.png` | PASS |
| M-19 | Change the activity level | M-18 | Edit profile, "very active", save | Calorie target rises | Rose | C | `journeys.cjs` | PASS |
| M-20 | No internet | Signed in | Go offline; add water; go online | Notice; entry visible at once; in the database after reconnecting | As expected; nothing written while offline | C | `offline.png`, `journeys.cjs` | PASS |
| M-21 | Notifications refused | Browser permission not granted | Open Settings > Reminders | Plain statement | "Notifications are turned off in your phone settings." (wording for a browser is slightly off, O-06) | C | `journeys.cjs` | PASS with note |
| M-22 | Language change in Settings | Signed in | Choose Telugu; reload; choose English | Stays Telugu after reload | As expected | C | `journeys.cjs` | PASS |
| M-23 | Sign out and in | Data present | Sign out, confirm, sign in | Same water total | As expected | C | `journeys.cjs` | PASS |
| M-24 | Five languages at 360 px | - | For te, ta, hi, kn, ml: choose, sign up, open Home, Food, Water, Heart, Settings | No sideways scrolling; little English left | Tamil Food screen scrolled sideways (FAIL), fixed; te, ta, hi: 0 English words on Home, Food, Water, Heart; kn, ml: plan words and two health buttons were English, translated | C 360 px | `docs/screenshots/journeys/*-home.png`, run output | PASS after fixes |
| M-25 | Phone Back button | Notification sheet open | Press Back; then Back on Water; then Back at Home | Sheet closes; Water to Food; FitMe goes to the background and stays alive | As expected | A | Run output | PASS |
| M-26 | Every reminder switch | Settings | Toggle each of the 15 switches and a weekday | Each changes state | 15 of 15; weekday toggled | C | Hand script output | PASS |
| M-27 | Watch list | Settings | Open the list and each of the 12 rows | All open | 12 of 12 | C | Hand script output | PASS |
| M-28 | Dead button | Plans screen | Press "See plans" | Something happens, or the button is not there | Did nothing (FAIL); removed there | C | UI audit, hand script | PASS after fix |
| M-29 | Touch size | Home | Tap 5 px above and below "Log food" | Still reaches the button | Yes; 8 px above does not | C | Hand script output | PASS |
| M-30 | Malayalam food words | Search index of 424 dishes | Search സാമ്പാർ and ചോറ് | Sambar; cooked rice | Nothing and noodles (FAIL); fixed | Search engine run | Run output | PASS after fix |
| M-31 | Regional examples from the brief | same | pappu, Tomato Pappu, Palakura Pappu, Tomato Pachadi, Aloo Curry, Aloo Fry, Tomato Potato Curry, Munakkaya Tomato | Right dish first; "pappu" offers choices | As listed in `FITME_FOOD_AND_NUTRITION_AUDIT.md` | Search engine run | Run output | PASS |
| M-32 | Android release script lines | Fresh install on the emulator | Run the added lines | Reach the sign-in screen | Reached; battery tip then shown as the script expects | A | Run output | PASS |
| M-33 | Real phone, real watch | - | - | - | - | - | - | BLOCKED |
| M-34 | Microphone speech | - | - | - | - | - | - | BLOCKED |
| M-35 | Photo scan with the real AI | - | - | - | - | - | - | BLOCKED |
| M-36 | iPhone | - | - | - | - | - | - | BLOCKED |
| M-37 | Reminder history on a phone (tray, foreground, tap) | - | - | - | - | - | - | NOT DONE (emulator time); code paths reviewed only |

Screenshots named without a folder were kept in a scratch folder during the work and looked at; the ones under `docs/screenshots/engage` and `docs/screenshots/journeys` are in the repository.
