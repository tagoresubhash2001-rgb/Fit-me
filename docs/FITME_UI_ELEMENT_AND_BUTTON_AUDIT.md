# FitMe UI element and button audit

23 December 2026, final pass on the finished branch `feature/product-review`. Raw data: `docs/ui-audit.json`. Tool: `e2e/ui-audit.cjs`.

## How it was done

1. A test account was created on the Firebase emulators and taken through onboarding. Chrome, Pixel 7 size.
2. Each of the 21 member screens was opened and every visible control was listed: buttons, links, fields, selects, switches, tabs, expandable rows (name, type, size, enabled or not).
3. Every button, link, tab and row was then pressed **one at a time, each on a freshly opened copy of the screen**, and the robot recorded what happened: a new screen, a sheet or menu, a change on the screen, a message, a call to the server, scrolling.
4. Controls that end the session (sign out, delete account, disconnect) are never pressed by the robot; they are covered by `offboarding.cjs` and `journeys.cjs`. Fields are covered by the form run-throughs.
5. Everything the robot reported as "nothing happened" or "could not be pressed" was then pressed by hand-written checks, and the result is written in the table.

The first three robot runs were thrown away: the robot could press a neighbouring control by mistake (D-14). It now marks each control before pressing it.

## Totals

| | Count |
|---|---|
| Screens | 21 |
| Controls listed | 583 |
| Pressed singly by the robot with an effect seen | 245 |
| Reported as doing nothing or not pressable, then confirmed by hand or keyboard | 52 |
| Fields and session-ending controls covered by other runs | 43 |
| Shell controls on other screens (pressed once on Home) | 230 |
| Disabled in the tested state | 13 |
| Not run | 0 |
| Still unexplained | 0 |
| Controls without a name | 0 |
| JavaScript errors during the run | 0 |

## Findings

| Finding | Severity | Status |
|---|---|---|
| "See plans" on the Plans screen did nothing | P3 | Fixed (D-10); the button is not shown there |
| Small buttons and inline links below 40 px in one direction: 129 listed. Buttons of the small size look 36 px high but now have a 48 px tap area; switches are part of a 48 px row | P3 | Improved (D-11). Inline text links (15 to 16 px high) left as they are |
| A selected tab does nothing when pressed again | - | Correct behaviour |
| No dead button remains in the member app at phone size | - | - |

## Controls that were disabled when tested (13)

| Screen | Control | State it was in |
|---|---|---|
| Home | Resend in 57s | Waiting period after the verification email |
| Food | Continue | Nothing chosen yet |
| Planner | Next; Thursday, Friday, Saturday | Days after today (the planner is locked on the free plan) |
| Water | Add | Own amount field empty |
| Steps | Decrease; Save | Count at zero; nothing typed |
| Heart, Help | Send message | Message field empty |
| Blood sugar | Export CSV; Export PDF | No readings to export |

The reasons are read from the screens; each control was not enabled and pressed in this audit, except where a run-through does so (water amount, steps, blood sugar export in `care.cjs`, help message in the integration tests).

## What this audit does not cover

- Sheets opened from the screens (add food, edit entry, notifications, points, edit profile and others) were opened by the robot but their inner buttons were not pressed one by one; they are exercised by `food-log.cjs`, `engage.cjs`, `journeys.cjs`, `care.cjs`, `timer.cjs`, `yoga.cjs`.
- Website pages and the admin panel.
- Tablet and desktop layouts (same controls, different arrangement; `web-app.cjs` opens them at 5 widths).
- Hover and focus looks were not judged one by one; keyboard focus order is covered by the keyboard run and axe.
- Per-control analytics: only the events in `FITME_GROWTH_AND_RETENTION_REVIEW.md` exist.
- Loading, error and offline states per control: covered for the new parts in `FITME_UX_UI_AUDIT.md` and by the offline journey, not per control.
- Translation of each label: see `FITME_LOCALIZATION_ARCHITECTURE.md`.

## Inventory by screen

Status: PASS = an effect was seen. PASS (hand) = confirmed by a hand-written check. COVERED = exercised by another run. SEE HOME = same shell control as on Home.

### /  (28 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Keyboard-only link, hidden until focused. Keyboard run passes | 32 x 16 | PASS (keyboard) |
| 2 | button | Upgrade | Goes to /plans, changes the screen, calls the server | 78 x 36 | PASS |
| 3 | button | Notifications | Opens a sheet or menu, changes the screen | 40 x 40 | PASS |
| 4 | button | Profile, Settings | Goes to /settings, changes the screen, shows a message | 40 x 40 | PASS |
| 5 | button | 2,164kcal left | Goes to /food, changes the screen | 151 x 32 | PASS |
| 6 | button | Log food | Goes to /food, changes the screen | 84 x 36 | PASS |
| 7 | button | Close | Changes the screen | 40 x 40 | PASS |
| 8 | button | I've verified | Hand check: answers "not verified yet" | 103 x 36 | PASS (hand) |
| 9 | button | Resend in 57s | Disabled in this state | 119 x 36 | N/A |
| 10 | button | See plans | Goes to /plans, changes the screen, calls the server | 91 x 36 | PASS |
| 11 | button | Water | Goes to /health/water, changes the screen | 182 x 170 | PASS |
| 12 | button | Add 250 ml | Changes the screen, shows a message, scrolls | 150 x 36 | PASS |
| 13 | button | Steps | Goes to /health/steps, changes the screen | 182 x 170 | PASS |
| 14 | button | Workout | Goes to /workouts, changes the screen, calls the server | 182 x 94 | PASS |
| 15 | button | Sleep | Goes to /health/sleep, changes the screen, scrolls | 182 x 94 | PASS |
| 16 | button | Heart rate | Goes to /health/heart, changes the screen, scrolls | 182 x 112 | PASS |
| 17 | button | Stress | Goes to /breathe, changes the screen, shows a message | 182 x 112 | PASS |
| 18 | button | Weight | Goes to /health/weight, changes the screen, scrolls | 182 x 128 | PASS |
| 19 | button | FitMe Points | Opens a sheet or menu, changes the screen, scrolls | 182 x 128 | PASS |
| 20 | button | Streaks and badges | Goes to /health/progress, changes the screen | 182 x 108 | PASS |
| 21 | button | Today's schedule | Goes to /planner, changes the screen | 378 x 72 | PASS |
| 22 | button | See plans | Goes to /plans, changes the screen, calls the server | 56 x 28 | PASS |
| 23 | button | Talk to Jai or Jaya | Opens a sheet or menu, changes the screen | 56 x 56 | PASS |
| 24 | a | Home | Goes to / | 72 x 57 | PASS |
| 25 | a | Planner | Goes to /planner, changes the screen | 72 x 57 | PASS |
| 26 | a | Health | Goes to /health, changes the screen | 72 x 57 | PASS |
| 27 | a | Workouts | Goes to /workouts, changes the screen | 72 x 57 | PASS |
| 28 | a | Store | Goes to /store, changes the screen | 72 x 57 | PASS |

### /food  (20 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button | Back | Goes to /food, changes the screen | 40 x 40 | PASS |
| 7 | button | Continue | Disabled in this state | 40 x 40 | N/A |
| 8 | button | Add | Opens a sheet or menu, changes the screen | 80 x 36 | PASS |
| 9 | button | Add | Opens a sheet or menu, changes the screen | 80 x 36 | PASS |
| 10 | button | Add | Opens a sheet or menu, changes the screen | 80 x 36 | PASS |
| 11 | button | Add | Opens a sheet or menu, changes the screen | 80 x 36 | PASS |
| 12 | button | Add | Opens a sheet or menu, changes the screen, scrolls | 80 x 36 | PASS |
| 13 | button | Copy a full day | Opens a sheet or menu, changes the screen, scrolls | 174 x 48 | PASS |
| 14 | button | Add your own meal | Opens a sheet or menu, changes the screen, scrolls | 204 x 48 | PASS |
| 15 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 16 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 17 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 18 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 19 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 20 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /planner  (26 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button | Create a plan | Goes to /planner/create, changes the screen | 137 x 36 | PASS |
| 7 | button (tab) | Week | Goes to /planner | 106 x 40 | PASS |
| 8 | button (tab) | Month | Goes to /planner, changes the screen | 106 x 40 | PASS |
| 9 | button | Previous | Goes to /planner, changes the screen | 40 x 40 | PASS |
| 10 | button | Next | Disabled in this state | 40 x 40 | N/A |
| 11 | button | Today | Goes to /planner | 69 x 36 | PASS |
| 12 | button | Sunday, December 20 | Changes the screen | 49 x 40 | PASS |
| 13 | button | Monday, December 21 | Changes the screen | 49 x 40 | PASS |
| 14 | button | Tuesday, December 22 | Changes the screen | 49 x 40 | PASS |
| 15 | button | Wednesday, December 23 | Today is already selected. Another day changes the planner (hand check) | 49 x 40 | PASS (hand) |
| 16 | button | Thursday, December 24 | Disabled in this state | 49 x 40 | N/A |
| 17 | button | Friday, December 25 | Disabled in this state | 49 x 40 | N/A |
| 18 | button | Saturday, December 26 | Disabled in this state | 49 x 40 | N/A |
| 19 | button | Food logged0 kcal | Goes to /food, changes the screen | 346 x 43 | PASS |
| 20 | button | See plans | Goes to /plans, changes the screen, calls the server | 89 x 36 | PASS |
| 21 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 22 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 23 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 24 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 25 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 26 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /planner/create  (47 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button (tab) | Meals | Goes to /planner/create, calls the server | 184 x 40 | PASS |
| 7 | button (tab) | Fitness | Goes to /planner/create, changes the screen | 184 x 40 | PASS |
| 8 | a | Change in Settings | Goes to /settings#profile, changes the screen, shows a message, scrolls | 119 x 16 | PASS |
| 9 | button (tab) | 1 day | Changes the screen | 167 x 40 | PASS |
| 10 | button (tab) | 7 days | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 167 x 40 | PASS (hand) |
| 11 | button (checkbox) | South Indian | Changes the screen | 104 x 40 | PASS |
| 12 | button (checkbox) | Andhra and Telangana | Changes the screen | 166 x 40 | PASS |
| 13 | button (checkbox) | Kerala | Changes the screen | 65 x 40 | PASS |
| 14 | button (checkbox) | North Indian | Changes the screen | 103 x 40 | PASS |
| 15 | button (checkbox) | Punjabi | Changes the screen | 72 x 40 | PASS |
| 16 | button (checkbox) | Gujarati | Changes the screen | 74 x 40 | PASS |
| 17 | button (checkbox) | Indo-Chinese | Changes the screen | 112 x 40 | PASS |
| 18 | button (checkbox) | Global | Changes the screen | 66 x 40 | PASS |
| 19 | button (checkbox) | Italian | Changes the screen | 63 x 40 | PASS |
| 20 | button (checkbox) | American | Changes the screen, scrolls | 86 x 40 | PASS |
| 21 | button (checkbox) | Middle Eastern | Changes the screen, scrolls | 119 x 40 | PASS |
| 22 | button (checkbox) | Indonesian | Changes the screen, scrolls | 94 x 40 | PASS |
| 23 | button (checkbox) | Rice | Changes the screen, scrolls | 53 x 40 | PASS |
| 24 | button (checkbox) | Wheat flour (atta) | Changes the screen, scrolls | 136 x 40 | PASS |
| 25 | button (checkbox) | Ragi | Changes the screen, scrolls | 53 x 40 | PASS |
| 26 | button (checkbox) | Oats | Changes the screen, scrolls | 55 x 40 | PASS |
| 27 | button (checkbox) | Moong dal | Changes the screen, scrolls | 92 x 40 | PASS |
| 28 | button (checkbox) | Toor dal | Changes the screen, scrolls | 76 x 40 | PASS |
| 29 | button (checkbox) | Chana dal | Changes the screen, scrolls | 88 x 40 | PASS |
| 30 | button (checkbox) | Rajma | Changes the screen, scrolls | 64 x 40 | PASS |
| 31 | button (checkbox) | Chickpeas | Changes the screen, scrolls | 92 x 40 | PASS |
| 32 | button (checkbox) | Paneer | Changes the screen, scrolls | 70 x 40 | PASS |
| 33 | button (checkbox) | Curd | Changes the screen, scrolls | 56 x 40 | PASS |
| 34 | button (checkbox) | Eggs | Changes the screen, scrolls | 57 x 40 | PASS |
| 35 | button (checkbox) | Chicken | Changes the screen, scrolls | 77 x 40 | PASS |
| 36 | button (checkbox) | Fish | Changes the screen, scrolls | 52 x 40 | PASS |
| 37 | button (checkbox) | Spinach | Changes the screen, scrolls | 76 x 40 | PASS |
| 38 | button (checkbox) | Potato | Changes the screen, scrolls | 66 x 40 | PASS |
| 39 | button (switch) | Budget-friendlyPrefers everyday ingredients like dal, rice,  | Changes the screen, scrolls | 56 x 32 | PASS |
| 40 | button (switch) | I track my blood sugarNo sweet drinks, more fibre, fewer lar | Changes the screen, scrolls | 56 x 32 | PASS |
| 41 | button | Create meal plan | Changes the screen, scrolls | 346 x 48 | PASS |
| 42 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 43 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 44 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 45 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 46 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 47 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /health/water  (36 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button | Glucose | Goes to /glucose, changes the screen | 127 x 48 | PASS |
| 7 | button | Medicines | Goes to /medicines, changes the screen | 143 x 48 | PASS |
| 8 | a | Get the app | Goes to /download, changes the screen | 320 x 34 | PASS |
| 9 | button (tab) | Water | Calls the server | 55 x 40 | PASS |
| 10 | button (tab) | Weight | Goes to /health/weight, changes the screen | 60 x 40 | PASS |
| 11 | button (tab) | Sleep | Goes to /health/sleep, changes the screen | 55 x 40 | PASS |
| 12 | button (tab) | Steps | Goes to /health/steps, changes the screen | 55 x 40 | PASS |
| 13 | button (tab) | Heart | Goes to /health/heart, changes the screen | 55 x 40 | PASS |
| 14 | button (tab) | Progress | Goes to /health/progress, changes the screen | 72 x 40 | PASS |
| 15 | button (tab) | 7 days | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 90 x 40 | PASS (hand) |
| 16 | button (tab) | 30 days | Goes to /health/water, changes the screen | 90 x 40 | PASS |
| 17 | button (tab) | 90 days | Goes to /health/water, changes the screen | 90 x 40 | PASS |
| 18 | button (tab) | 1 year | Goes to /health/water, changes the screen | 90 x 40 | PASS |
| 19 | button | Remove 250 ml | Changes the screen, shows a message | 56 x 56 | PASS |
| 20 | button | Add 250 ml | Changes the screen, shows a message | 56 x 56 | PASS |
| 21 | button | 100 ml | Changes the screen, shows a message | 74 x 40 | PASS |
| 22 | button | 250 ml· Glass | Changes the screen, shows a message | 119 x 40 | PASS |
| 23 | button | 500 ml· Bottle | Changes the screen, shows a message | 121 x 40 | PASS |
| 24 | button | 750 ml | Changes the screen, shows a message | 74 x 40 | PASS |
| 25 | button | 1,000 ml | Changes the screen, shows a message | 86 x 40 | PASS |
| 26 | input | Custom amount | Not pressed by the robot. Fields are filled in by the form run-throughs | 149 x 48 | COVERED |
| 27 | select | Custom amount: Unit | Not pressed by the robot. Fields are filled in by the form run-throughs | 112 x 48 | COVERED |
| 28 | button | Add | Disabled in this state | 69 x 48 | N/A |
| 29 | button | Change target | Opens a sheet or menu, changes the screen, scrolls | 118 x 36 | PASS |
| 30 | button | More actions | Opens a sheet or menu, changes the screen, calls the server, scrolls | 40 x 40 | PASS |
| 31 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 32 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 33 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 34 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 35 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 36 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /health/weight  (34 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button | Glucose | Goes to /glucose, changes the screen, calls the server | 127 x 48 | PASS |
| 7 | button | Medicines | Goes to /medicines, changes the screen | 143 x 48 | PASS |
| 8 | a | Get the app | Goes to /download, changes the screen | 320 x 34 | PASS |
| 9 | button (tab) | Water | Goes to /health/water, changes the screen, calls the server | 55 x 40 | PASS |
| 10 | button (tab) | Weight | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 60 x 40 | PASS (hand) |
| 11 | button (tab) | Sleep | Goes to /health/sleep, changes the screen | 55 x 40 | PASS |
| 12 | button (tab) | Steps | Goes to /health/steps, changes the screen | 55 x 40 | PASS |
| 13 | button (tab) | Heart | Goes to /health/heart, changes the screen | 55 x 40 | PASS |
| 14 | button (tab) | Progress | Goes to /health/progress, changes the screen | 72 x 40 | PASS |
| 15 | button (tab) | 7 days | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 90 x 40 | PASS (hand) |
| 16 | button (tab) | 30 days | Goes to /health/weight, changes the screen | 90 x 40 | PASS |
| 17 | button (tab) | 90 days | Goes to /health/weight, changes the screen | 90 x 40 | PASS |
| 18 | button (tab) | 1 year | Goes to /health/weight, changes the screen | 90 x 40 | PASS |
| 19 | input | Weight (kg) | Not pressed by the robot. Fields are filled in by the form run-throughs | 226 x 48 | COVERED |
| 20 | select | Weight: Unit | Not pressed by the robot. Fields are filled in by the form run-throughs | 112 x 48 | COVERED |
| 21 | input [range] | Weight Adjust with slider | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 32 | COVERED |
| 22 | input [date] | Date | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 23 | input | Waist | Not pressed by the robot. Fields are filled in by the form run-throughs | 110 x 48 | COVERED |
| 24 | input | Chest | Not pressed by the robot. Fields are filled in by the form run-throughs | 110 x 48 | COVERED |
| 25 | input | Hip | Not pressed by the robot. Fields are filled in by the form run-throughs | 110 x 48 | COVERED |
| 26 | button | Save | Changes the screen, shows a message, scrolls | 346 x 48 | PASS |
| 27 | button | Add photo | Opens a sheet or menu, changes the screen, scrolls | 141 x 48 | PASS |
| 28 | button (switch) | Blur until tappedPhotos stay blurred until you tap them. | Changes the screen, scrolls | 56 x 32 | PASS |
| 29 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 30 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 31 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 32 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 33 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 34 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /health/sleep  (33 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button | Glucose | Goes to /glucose, changes the screen | 127 x 48 | PASS |
| 7 | button | Medicines | Goes to /medicines, changes the screen | 143 x 48 | PASS |
| 8 | a | Get the app | Goes to /download, changes the screen | 320 x 34 | PASS |
| 9 | button (tab) | Water | Goes to /health/water, changes the screen, calls the server | 55 x 40 | PASS |
| 10 | button (tab) | Weight | Goes to /health/weight, changes the screen | 60 x 40 | PASS |
| 11 | button (tab) | Sleep | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 55 x 40 | PASS (hand) |
| 12 | button (tab) | Steps | Goes to /health/steps, changes the screen | 55 x 40 | PASS |
| 13 | button (tab) | Heart | Goes to /health/heart, changes the screen | 55 x 40 | PASS |
| 14 | button (tab) | Progress | Goes to /health/progress, changes the screen | 72 x 40 | PASS |
| 15 | button (tab) | 7 days | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 90 x 40 | PASS (hand) |
| 16 | button (tab) | 30 days | Goes to /health/sleep, changes the screen | 90 x 40 | PASS |
| 17 | button (tab) | 90 days | Goes to /health/sleep, changes the screen | 90 x 40 | PASS |
| 18 | button (tab) | 1 year | Goes to /health/sleep, changes the screen | 90 x 40 | PASS |
| 19 | input [date] | Morning of | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 20 | input [time] | Went to bed | Not pressed by the robot. Fields are filled in by the form run-throughs | 169 x 48 | COVERED |
| 21 | input [time] | Woke up | Not pressed by the robot. Fields are filled in by the form run-throughs | 169 x 48 | COVERED |
| 22 | button | Very poorly | Changes the screen, scrolls | 66 x 48 | PASS |
| 23 | button | Poorly | Changes the screen, scrolls | 66 x 48 | PASS |
| 24 | button | OK | Scrolls | 66 x 48 | PASS |
| 25 | button | Well | Changes the screen, scrolls | 66 x 48 | PASS |
| 26 | button | Very well | Changes the screen, scrolls | 66 x 48 | PASS |
| 27 | button | Save | Changes the screen, shows a message, scrolls | 346 x 48 | PASS |
| 28 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 29 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 30 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 31 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 32 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 33 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /health/steps  (30 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button | Glucose | Goes to /glucose, changes the screen | 127 x 48 | PASS |
| 7 | button | Medicines | Goes to /medicines, changes the screen | 143 x 48 | PASS |
| 8 | a | Get the app | Goes to /download, changes the screen | 320 x 34 | PASS |
| 9 | button (tab) | Water | Goes to /health/water, changes the screen, calls the server | 55 x 40 | PASS |
| 10 | button (tab) | Weight | Goes to /health/weight, changes the screen | 60 x 40 | PASS |
| 11 | button (tab) | Sleep | Goes to /health/sleep, changes the screen | 55 x 40 | PASS |
| 12 | button (tab) | Steps | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 55 x 40 | PASS (hand) |
| 13 | button (tab) | Heart | Goes to /health/heart, changes the screen | 55 x 40 | PASS |
| 14 | button (tab) | Progress | Goes to /health/progress, changes the screen | 72 x 40 | PASS |
| 15 | button (tab) | 7 days | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 90 x 40 | PASS (hand) |
| 16 | button (tab) | 30 days | Goes to /health/steps, changes the screen | 90 x 40 | PASS |
| 17 | button (tab) | 90 days | Goes to /health/steps, changes the screen | 90 x 40 | PASS |
| 18 | button (tab) | 1 year | Goes to /health/steps, changes the screen | 90 x 40 | PASS |
| 19 | a | Connected devices | Goes to /settings#devices, changes the screen, shows a message, scrolls | 122 x 16 | PASS |
| 20 | button | Decrease | Disabled in this state | 44 x 44 | N/A |
| 21 | input | Steps | Not pressed by the robot. Fields are filled in by the form run-throughs | 242 x 48 | COVERED |
| 22 | button | Increase | Changes the screen, scrolls | 44 x 44 | PASS |
| 23 | input [date] | Date | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 24 | button | Save | Disabled in this state | 346 x 48 | N/A |
| 25 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 26 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 27 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 28 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 29 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 30 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /health/heart  (14 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | select | TopicQuestionSomething is not workingPlans and paymentsFeedb | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 44 | COVERED |
| 7 | textarea | Message | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 128 | COVERED |
| 8 | button | Send message | Disabled in this state | 147 x 48 | N/A |
| 9 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 10 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 11 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 12 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 13 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 14 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /health/progress  (21 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button | Glucose | Goes to /glucose, changes the screen, calls the server | 127 x 48 | PASS |
| 7 | button | Medicines | Goes to /medicines, changes the screen | 143 x 48 | PASS |
| 8 | a | Get the app | Goes to /download, changes the screen | 320 x 34 | PASS |
| 9 | button (tab) | Water | Goes to /health/water, changes the screen, calls the server | 55 x 40 | PASS |
| 10 | button (tab) | Weight | Goes to /health/weight, changes the screen | 60 x 40 | PASS |
| 11 | button (tab) | Sleep | Goes to /health/sleep, changes the screen | 55 x 40 | PASS |
| 12 | button (tab) | Steps | Goes to /health/steps, changes the screen | 55 x 40 | PASS |
| 13 | button (tab) | Heart | Goes to /health/heart, changes the screen | 55 x 40 | PASS |
| 14 | button (tab) | Progress | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 72 x 40 | PASS (hand) |
| 15 | button | See plans | Goes to /plans, changes the screen, calls the server | 91 x 36 | PASS |
| 16 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 17 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 18 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 19 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 20 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 21 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /workouts  (22 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | 2,164kcal left | Header, bottom bar or coach button: pressed once on Home | 151 x 32 | SEE HOME |
| 6 | button | Yoga | Goes to /yoga, changes the screen | 104 x 48 | PASS |
| 7 | button | Fitness plan | Goes to /planner/create, changes the screen | 156 x 48 | PASS |
| 8 | button | Timer | Opens a sheet or menu, changes the screen | 110 x 48 | PASS |
| 9 | button | Track a route | Opens a sheet or menu, changes the screen | 163 x 48 | PASS |
| 10 | button (tab) | Start workout | This is the selected tab; the Start workout button below it starts a session (hand check) | 121 x 40 | PASS (hand) |
| 11 | button (tab) | Exercise library | Changes the screen | 121 x 40 | PASS |
| 12 | button (tab) | History | Changes the screen | 121 x 40 | PASS |
| 13 | input | Workout name | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 14 | button | Start workout | Changes the screen | 346 x 48 | PASS |
| 15 | button | AI workout generator | Hand check on a fresh account: opens Plans | 378 x 90 | PASS (hand) |
| 16 | button | See plans | Hand check on a fresh account: opens Plans | 56 x 28 | PASS (hand) |
| 17 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 18 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 19 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 20 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 21 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 22 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /yoga  (50 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts0:03 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button (tab) | Sessions | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 90 x 40 | PASS (hand) |
| 8 | button (tab) | Poses | Changes the screen | 90 x 40 | PASS |
| 9 | button (tab) | Routines | Changes the screen | 90 x 40 | PASS |
| 10 | button (tab) | History | Changes the screen | 90 x 40 | PASS |
| 11 | button | Safety check | Opens a sheet or menu, changes the screen | 113 x 36 | PASS |
| 12 | button | Beginner basics | Opens a sheet or menu, changes the screen | 378 x 104 | PASS |
| 13 | button | Morning energiser | Opens a sheet or menu, changes the screen | 378 x 104 | PASS |
| 14 | button | Evening unwind | Opens a sheet or menu, changes the screen | 378 x 104 | PASS |
| 15 | button | Deep relaxation | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 16 | button | Breathing basics | Opens a sheet or menu, changes the screen, scrolls | 378 x 122 | PASS |
| 17 | button | Breath meditation | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 18 | button | All | Scrolls | 41 x 36 | PASS |
| 19 | button | Beginner | Changes the screen, scrolls | 81 x 36 | PASS |
| 20 | button | Intermediate | Changes the screen, scrolls | 103 x 36 | PASS |
| 21 | button | Advanced | Changes the screen, scrolls | 88 x 36 | PASS |
| 22 | button | Morning | Changes the screen, scrolls | 77 x 36 | PASS |
| 23 | button | Evening | Changes the screen, scrolls | 75 x 36 | PASS |
| 24 | button | Weight management | Changes the screen, scrolls | 153 x 36 | PASS |
| 25 | button | Flexibility | Changes the screen, scrolls | 84 x 36 | PASS |
| 26 | button | Relaxation | Changes the screen, scrolls | 90 x 36 | PASS |
| 27 | button | Meditation | Changes the screen, scrolls | 91 x 36 | PASS |
| 28 | button | Breathing | Changes the screen, scrolls | 85 x 36 | PASS |
| 29 | button | Chair yoga | Changes the screen, scrolls | 92 x 36 | PASS |
| 30 | button | Senior-friendly | Changes the screen, scrolls | 121 x 36 | PASS |
| 31 | button | Beginner basics | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 32 | button | Morning energiser | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 33 | button | Evening unwind | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 34 | button | Sun salutation, 3 rounds | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 35 | button | Active flow | Changes the screen | 378 x 104 | PASS |
| 36 | button | Flexibility | Opens a sheet or menu, changes the screen, calls the server, scrolls | 378 x 104 | PASS |
| 37 | button | Advanced flow | Opens a sheet or menu, changes the screen, shows a message, scrolls | 378 x 122 | PASS |
| 38 | button | Deep relaxation | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 39 | button | Breathing basics | Opens a sheet or menu, changes the screen, scrolls | 378 x 122 | PASS |
| 40 | button | Advanced breathing | Opens a sheet or menu, changes the screen, shows a message, scrolls | 378 x 122 | PASS |
| 41 | button | Breath meditation | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 42 | button | Body scan | Opens a sheet or menu, changes the screen, scrolls | 378 x 122 | PASS |
| 43 | button | Chair yoga | Opens a sheet or menu, changes the screen, scrolls | 378 x 104 | PASS |
| 44 | button | Gentle yoga for seniors | Opens a sheet or menu, changes the screen, scrolls | 378 x 122 | PASS |
| 45 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 46 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 47 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 48 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 49 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 50 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /breathe  (19 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts1:29 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button (tab) | Calm 4-6 | Calls the server | 110 x 40 | PASS |
| 8 | button (tab) | Box 4-4-4-4 | Changes the screen | 110 x 40 | PASS |
| 9 | button (tab) | Relax 4-7-8 | Changes the screen | 110 x 40 | PASS |
| 10 | button (tab) | 1 min | Changes the screen | 110 x 40 | PASS |
| 11 | button (tab) | 3 min | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 110 x 40 | PASS (hand) |
| 12 | button (tab) | 5 min | Changes the screen | 110 x 40 | PASS |
| 13 | button | Start | Changes the screen | 75 x 48 | PASS |
| 14 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 15 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 16 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 17 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 18 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 19 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /glucose  (20 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts1:46 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button | Add reading | Opens a sheet or menu, changes the screen, calls the server | 155 x 48 | PASS |
| 8 | button (tab) | 7 days | Changes the screen | 121 x 40 | PASS |
| 9 | button (tab) | 30 days | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 121 x 40 | PASS (hand) |
| 10 | button (tab) | 90 days | Changes the screen | 121 x 40 | PASS |
| 11 | button | Export CSV | Disabled in this state | 126 x 36 | N/A |
| 12 | button | Export PDF | Disabled in this state | 124 x 36 | N/A |
| 13 | button | My target ranges | Opens a sheet or menu, changes the screen, scrolls | 160 x 36 | PASS |
| 14 | a | Reminders | Goes to /settings#reminders, changes the screen, shows a message | 62 x 15 | PASS |
| 15 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 16 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 17 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 18 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 19 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 20 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /medicines  (13 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts2:00 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button | Add medicine | Opens a sheet or menu, changes the screen | 166 x 48 | PASS |
| 8 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 9 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 10 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 11 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 12 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 13 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /store  (13 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts2:05 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button | Notify me | Changes the screen, shows a message | 137 x 48 | PASS |
| 8 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 9 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 10 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 11 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 12 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 13 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /settings  (96 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts2:26 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button | Add profile photo | Opens a sheet or menu, changes the screen | 56 x 56 | PASS |
| 8 | button | Upgrade | Goes to /plans, changes the screen, calls the server | 82 x 36 | PASS |
| 9 | button | Edit profile | Opens a sheet or menu, changes the screen | 122 x 36 | PASS |
| 10 | button | Complete my profile | Opens a sheet or menu, changes the screen | 155 x 36 | PASS |
| 11 | button | Add mobile number | Changes the screen | 153 x 36 | PASS |
| 12 | button | See plans | Goes to /plans, changes the screen, calls the server, scrolls | 91 x 36 | PASS |
| 13 | summary | Which watches work with FitMe | Changes the screen, scrolls | 320 x 18 | PASS |
| 14 | summary | Samsung Galaxy WatchAwaiting hardware checkAndroid: Through  | Hand check: 12 of 12 rows open | 320 x 66 | PASS (hand) |
| 15 | summary | Google Pixel WatchAwaiting hardware checkAndroid: Through th | Hand check: 12 of 12 rows open | 320 x 42 | PASS (hand) |
| 16 | summary | FitbitAwaiting hardware checkAndroid: Through the health app | Hand check: 12 of 12 rows open | 320 x 58 | PASS (hand) |
| 17 | summary | Xiaomi Smart Band / WatchAwaiting hardware checkAndroid: Thr | Hand check: 12 of 12 rows open | 320 x 82 | PASS (hand) |
| 18 | summary | AmazfitAwaiting hardware checkAndroid: Through the health ap | Hand check: 12 of 12 rows open | 320 x 58 | PASS (hand) |
| 19 | summary | OnePlus WatchAwaiting hardware checkAndroid: Not confirmed y | Hand check: 12 of 12 rows open | 320 x 42 | PASS (hand) |
| 20 | summary | GarminAwaiting hardware checkAndroid: Through the health app | Hand check: 12 of 12 rows open | 320 x 58 | PASS (hand) |
| 21 | summary | NoiseAwaiting hardware checkAndroid: Not confirmed yet · iPh | Hand check: 12 of 12 rows open | 320 x 58 | PASS (hand) |
| 22 | summary | boAtAwaiting hardware checkAndroid: Not confirmed yet · iPho | Hand check: 12 of 12 rows open | 320 x 58 | PASS (hand) |
| 23 | summary | Apple WatchAwaiting hardware checkAndroid: Not possible · iP | Hand check: 12 of 12 rows open | 320 x 42 | PASS (hand) |
| 24 | summary | WHOOPAwaiting hardware checkAndroid: Through the health app  | Hand check: 12 of 12 rows open | 320 x 58 | PASS (hand) |
| 25 | summary | Oura RingAwaiting hardware checkAndroid: Through the health  | Hand check: 12 of 12 rows open | 320 x 58 | PASS (hand) |
| 26 | button | Allow | Opens a sheet or menu, changes the screen, scrolls | 65 x 36 | PASS |
| 27 | button | Allow | Opens a sheet or menu, changes the screen, scrolls | 65 x 36 | PASS |
| 28 | button | Allow | Opens a sheet or menu, changes the screen, scrolls | 65 x 36 | PASS |
| 29 | button | Allow | Opens a sheet or menu, changes the screen, scrolls | 65 x 36 | PASS |
| 30 | select | Language | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 31 | select | Height unit | Not pressed by the robot. Fields are filled in by the form run-throughs | 110 x 48 | COVERED |
| 32 | select | Weight unit | Not pressed by the robot. Fields are filled in by the form run-throughs | 110 x 48 | COVERED |
| 33 | select | Volume unit | Not pressed by the robot. Fields are filled in by the form run-throughs | 110 x 48 | COVERED |
| 34 | button (tab) | Light | Scrolls | 110 x 40 | PASS |
| 35 | button (tab) | Dark | Changes the screen, scrolls | 110 x 40 | PASS |
| 36 | button (tab) | Match device | Changes the screen, scrolls | 110 x 40 | PASS |
| 37 | button | Country | Opens a sheet or menu, changes the screen, scrolls | 346 x 48 | PASS |
| 38 | input | Daily step goal | Not pressed by the robot. Fields are filled in by the form run-throughs | 260 x 48 | COVERED |
| 39 | button | Save | Changes the screen, shows a message, scrolls | 78 x 48 | PASS |
| 40 | button | Allow notifications | Opens a sheet or menu, changes the screen, scrolls | 145 x 36 | PASS |
| 41 | button (switch) | All remindersSwitch every reminder on or off at once. | Changes the screen, scrolls | 56 x 32 | PASS |
| 42 | button (switch) | WaterSpread through your day. Stops for the day once you rea | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 43 | select | How often | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 44 | input [time] | From | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 45 | input [time] | To | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 46 | select | Glass size | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 47 | button (switch) | Breakfast | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 48 | input [time] | Time | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 49 | button (switch) | Lunch | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 50 | input [time] | Time | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 51 | button (switch) | Snack | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 52 | input [time] | Time | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 53 | button (switch) | Dinner | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 54 | input [time] | Time | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 55 | button (switch) | WorkoutAt your planned workout time, or on the days you choo | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 56 | input [time] | Time | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 57 | button | Mon | Hand check: 15 of 15 switches and a weekday change state | 52 x 44 | PASS (hand) |
| 58 | button | Tue | Hand check: 15 of 15 switches and a weekday change state | 49 x 44 | PASS (hand) |
| 59 | button | Wed | Hand check: 15 of 15 switches and a weekday change state | 52 x 44 | PASS (hand) |
| 60 | button | Thu | Hand check: 15 of 15 switches and a weekday change state | 50 x 44 | PASS (hand) |
| 61 | button | Fri | Hand check: 15 of 15 switches and a weekday change state | 44 x 44 | PASS (hand) |
| 62 | button | Sat | Hand check: 15 of 15 switches and a weekday change state | 46 x 44 | PASS (hand) |
| 63 | button | Sun | Hand check: 15 of 15 switches and a weekday change state | 50 x 44 | PASS (hand) |
| 64 | button (switch) | Bedtime | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 65 | select | How early | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 66 | button (switch) | Weekly weigh-in | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 67 | select | Day | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 68 | input [time] | Time | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 69 | button (switch) | Planner tasksAt the time of each planned task. | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 70 | select | When | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 71 | button (switch) | Yoga | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 72 | button (switch) | MedicinesAt each medicine's own times. Switch single medicin | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 73 | button (switch) | Glucose checkAt the times you choose. | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 74 | button (switch) | WalkA nudge to move. Skipped once you reach today's step goa | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 75 | button (switch) | Evening summaryA short look at your day. | Hand check: 15 of 15 switches and a weekday change state | 56 x 32 | PASS (hand) |
| 76 | input [time] | Time | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 48 | COVERED |
| 77 | input [time] | From | Not pressed by the robot. Fields are filled in by the form run-throughs | 167 x 48 | COVERED |
| 78 | input [time] | To | Not pressed by the robot. Fields are filled in by the form run-throughs | 167 x 48 | COVERED |
| 79 | button | Use my routine again | Changes the screen, shows a message, scrolls | 185 x 36 | PASS |
| 80 | a | Go to Privacy | Goes to /settings#privacy, scrolls | 78 x 15 | PASS |
| 81 | button | Download my data | Changes the screen, shows a message, calls the server, scrolls | 346 x 48 | PASS |
| 82 | button | Download as CSV | Changes the screen, shows a message, calls the server, scrolls | 346 x 48 | PASS |
| 83 | a | Disconnect your watches and health apps. | Not pressed by the robot. Checked in offboarding.cjs and journeys.cjs | 268 x 16 | COVERED |
| 84 | a | Turn off permissions (camera, notifications, health data). | Goes to /settings#permissions, changes the screen, scrolls | 275 x 34 | PASS |
| 85 | button | Delete account | Not pressed by the robot. Checked in offboarding.cjs and journeys.cjs | 346 x 48 | COVERED |
| 86 | button | Sign out | Not pressed by the robot. Checked in offboarding.cjs and journeys.cjs | 380 x 48 | COVERED |
| 87 | button | Open | Goes to /stories, changes the screen | 64 x 36 | PASS |
| 88 | button | Open | Goes to /help, changes the screen | 64 x 36 | PASS |
| 89 | button | Send diagnostics | Changes the screen, shows a message, calls the server, scrolls | 137 x 36 | PASS |
| 90 | a | Privacy and health data | Goes to /privacy, changes the screen | 148 x 44 | PASS |
| 91 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 92 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 93 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 94 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 95 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 96 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /plans  (16 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts5:48 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button | Refresh my plan | Changes the screen, shows a message, calls the server | 156 x 36 | PASS |
| 8 | button | Get Premium | Goes to /pricing, changes the screen | 346 x 48 | PASS |
| 9 | button | Upgrade to Pro | Goes to /pricing, changes the screen | 346 x 48 | PASS |
| 10 | a | Refunds and Cancellations Policy | Goes to /refund, changes the screen | 321 x 34 | PASS |
| 11 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 12 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 13 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 14 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 15 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 16 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /stories  (14 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts6:02 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button (tab) | Stories | Already the selected tab or range (aria-selected is true), so nothing should change. Pressing a neighbour changes the screen (hand check) | 184 x 40 | PASS (hand) |
| 8 | button (tab) | Share yours | Changes the screen | 184 x 40 | PASS |
| 9 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 10 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 11 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 12 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 13 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 14 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /help  (15 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts6:08 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | select | TopicQuestionSomething is not workingPlans and paymentsFeedb | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 44 | COVERED |
| 8 | textarea | Message | Not pressed by the robot. Fields are filled in by the form run-throughs | 346 x 128 | COVERED |
| 9 | button | Send message | Disabled in this state | 147 x 48 | N/A |
| 10 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 11 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 12 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 13 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 14 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 15 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |

### /ai  (16 controls)

| # | Type | Label | What happened when pressed | Size (px) | Status |
|---|---|---|---|---|---|
| 1 | a | Skip to content | Header, bottom bar or coach button: pressed once on Home | 32 x 16 | SEE HOME |
| 2 | button | Upgrade | Header, bottom bar or coach button: pressed once on Home | 78 x 36 | SEE HOME |
| 3 | button | Notifications | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 4 | button | Profile, Settings | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 5 | button | Workouts6:10 | Header, bottom bar or coach button: pressed once on Home | 161 x 40 | SEE HOME |
| 6 | button | Pause | Header, bottom bar or coach button: pressed once on Home | 40 x 40 | SEE HOME |
| 7 | button | Scan a meal | Goes to /food, opens a sheet or menu, changes the screen, calls the server | 378 x 72 | PASS |
| 8 | button | Meal plan | Goes to /plans, changes the screen, calls the server | 378 x 72 | PASS |
| 9 | button | Workout | Goes to /plans, changes the screen, calls the server | 378 x 72 | PASS |
| 10 | button | Plan my week | Goes to /plans, changes the screen, calls the server | 378 x 72 | PASS |
| 11 | button | Talk to Jai or Jaya | Header, bottom bar or coach button: pressed once on Home | 56 x 56 | SEE HOME |
| 12 | a | Home | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 13 | a | Planner | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 14 | a | Health | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 15 | a | Workouts | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
| 16 | a | Store | Header, bottom bar or coach button: pressed once on Home | 72 x 57 | SEE HOME |
