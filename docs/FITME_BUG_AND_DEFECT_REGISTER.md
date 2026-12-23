# FitMe bug and defect register

23 December 2026. Branch `feature/product-review` against 2.13.0 (`df8f041`). A defect is closed only when the fix was made and checked. Severity: P0 critical, P1 high, P2 medium, P3 low.

## Closed

| ID | Sev | Problem (what the person saw) | Root cause | Fix | Regression check |
|---|---|---|---|---|---|
| D-01 | P2 | Sign-in errors, onboarding, weight, sleep, steps, timers, blood sugar and medicines were English for Telugu, Tamil and Hindi users; almost everything was English in Kannada and Malayalam | Missing texts fall back to English silently | 620 texts for Telugu, Tamil, Hindi; 1,171 for Kannada and Malayalam | `locales.test.ts`; `journeys.cjs` five-language run counts English words left on Home, Food, Water, Heart, Settings |
| D-02 | P2 | A person who cannot read English had to find a small corner menu to change language | Language choice was not a step | Language screen before sign-in | `LanguageFirst.test.tsx`; browser and Android emulator |
| D-03 | P2 | The bell did not exist until a message arrived; a reminder left no trace | Bell hidden when empty; reminders never stored | Notification centre | `engage.cjs` 5 steps; rules test |
| D-04 | P2 | New users saw three notices before today's calories on a phone | Order of cards | Calories first on phones | Screenshot; Android emulator check "calorie card on the first screen" |
| D-05 | P2 | Android: on first start a battery tip in English covered half of the language list and the Continue button | The tip was shown at app start, before any choice | The tip waits until a language is chosen | Emulator screenshot before and after |
| D-06 | P3 | Android: the same tip was partly under the coach button | Stacking order | Tip drawn above the button | Emulator |
| D-07 | P2 | Android: the phone's Back button had no rule for open panels | No Back handler existed | Back closes the newest open sheet, then goes one screen back, then puts FitMe in the background | `backButton.test.ts`; emulator: sheet closed, Home kept, Water to Food, process alive. Note: whether Back failed before could not be shown (my first check was wrong), so this is recorded as hardening |
| D-08 | P2 | Typing സാമ്പാർ (sambar) in Malayalam found nothing; ചോറ് (rice) found noodles | Malayalam chillu letters and voicing after a nasal were unknown to the script-to-Latin step; "choru" was not a name for rice | `romanize` and rice aliases | 3 new checks in `foodSearch.test.ts` (123 pass) |
| D-09 | P2 | Tamil: the Food screen was 478 px wide on a 360 px phone (sideways scrolling) | One button label could not shrink | All buttons shorten long labels; Tamil text shortened | `journeys.cjs` checks sideways scrolling in five languages on five screens |
| D-10 | P3 | "See plans" on the Plans screen did nothing | The card links to the screen it is already on | Button not shown there | UI audit found it; hand check after the fix: 0 such buttons |
| D-11 | P3 | Small buttons were 36 px high (below a comfortable touch size) | Design size | Same look, 48 px tap area | Browser check: a tap 5 px above or below the button still reaches it |
| D-12 | P2 | Screen readers: the calorie card's list contained plain paragraphs (invalid list) | Notes placed inside the list; present before when calories were burned, always after the ring change | Notes moved beside the list | axe: 6 violations before the fix, 0 after |
| D-13 | P2 | No reward for healthy routines; nothing to come back for | Feature missing | FitMe Points with a server ledger | `points.test.ts`, integration, rules, `engage.cjs` |
| D-14 | - | Test tool: the button robot could press a neighbouring button | Two different "visible" filters | Each control is marked before it is pressed; controls that end the session are refused | Results of the faulty runs were discarded |

## Open

| ID | Sev | Problem | Root cause | Impact | Needs | Next action |
|---|---|---|---|---|---|---|
| O-01 | P1 | The live food list still has up to 4,944 foods with 0 g carbohydrate and lacks the 76 regional dishes | The food seed is not part of any release | People who count carbohydrate see wrong values | Owner: GitHub "workflow" permission step, then approval of the seed after the trial run | Backup and trial run, show numbers, then seed |
| O-02 | P2 | Yoga and the plan builder are English in Telugu, Tamil, Hindi (400 texts each); Kannada and Malayalam still miss 874 texts | Volume | English islands in those screens | Translation time, native review | Continue in a follow-up |
| O-03 | P2 | Translations were not checked by native speakers | - | Possible awkward or wrong words, medical texts included | Reviewers | Review before a wide launch |
| O-04 | P2 | Real phone, real watch, microphone, photo AI not tested | No hardware or key here | Unknown behaviour on devices | Hardware | Owner's phone test |
| O-05 | P3 | The coach button can sit on top of the lowest control at the right edge while scrolling | Floating button | A switch may need a small scroll to reach | Design decision | Add bottom space or hide while scrolling |
| O-06 | P3 | In a desktop browser the reminders card says "turned off in your phone settings" | One text for all devices | Slightly wrong word | - | Separate text for the browser |
| O-07 | P3 | Home shows nine tiles, so one place is empty in the last row on phones | Added tile | Cosmetic | Design decision | - |
| O-08 | P3 | After an in-app fallback delete (server unreachable) the points documents remain | Clients may not delete points | Leftover rule names and dates, no health values | Small server job | - |
| O-09 | P3 | `food_logged` does not say how the food was found | Label reserved, not filled | Less detail in the funnel | - | Fill at each entry point |
| O-10 | P3 | `e2e/devices-flow.cjs` is out of date (looks for a heading removed earlier) | Old script | None for users | - | Update or retire |
| O-11 | - | "Free plan", "Upgrade" and "Pro" are shown although the brief says everything is free | Live "Free Launch" switch and plan screens are owner decisions | Mixed message | Owner decision | Decide; then hide plan elements if free |
| O-12 | P3 | Weekly reflection and habit suggestions | Not built | - | - | Later |
| O-13 | Medium (existing) | Firebase packages with known notices: app 7 high and 3 moderate, functions 8 moderate | Dependencies | Unchanged by this work | Own update and test round | Later |
