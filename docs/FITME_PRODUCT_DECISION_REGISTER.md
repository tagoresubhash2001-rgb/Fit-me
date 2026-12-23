# FitMe product decision register

23 December 2026. One entry per important decision: why it exists, how it works, why not otherwise, what if it fails, how it is checked.

| # | Decision | Why | Why not the alternative | What if | Evidence |
|---|---|---|---|---|---|
| D1 | Language screen before sign-in, each language in its own script | A person who cannot read English must be able to start | A corner menu with an icon needs reading "English" first | Storage blocked: the screen is skipped rather than shown on every visit | `LanguageFirst.test.tsx`, browser run in Telugu |
| D2 | Bell always visible | People must be able to find a reminder again | Hiding an empty bell teaches nobody where notifications are | No items: an empty state explains what will appear | `engage.cjs` |
| D3 | Reminder history holds only reminders the device showed | No invented history | Listing scheduled reminders would show things that may never have appeared | Swiped away before the app opens: not listed (documented) | Rules test, `engage.cjs` |
| D4 | Reminder history lives in the existing inbox | One list for the person, no duplicate collection | A new collection would duplicate reading, export and deletion code | App tries to forge a FitMe message: refused by rules | Rules test |
| D5 | Points are awarded only by the server from the person's own records | The app must not be trusted with rewards | Client-side awarding can be edited by anyone | Server unreachable: no points for now, logging unaffected | Integration test, `engage.cjs` |
| D6 | Points are never removed and never reward restriction | Health safety and trust | Loss and "burn more" mechanics create pressure | - | `points.test.ts` |
| D7 | Steady week = 5 of 7 days | Rest and sick days are part of health | A 7-day streak punishes one missed day | - | `points.test.ts` |
| D8 | Dual ring: food outside, activity inside; burned energy is not added to "remaining" | The target already includes the activity level | Adding it would count activity twice | No personal targets: inner ring hidden | `energy.test.ts`, screenshot |
| D9 | Inner ring goal depends on the data source | A reachable, true goal | One whole-day goal would always look empty without a watch | Sedentary and no watch: no inner ring | `energy.test.ts` |
| D10 | Today's numbers before account notices on phones | Primary job first | Removing the notices would hide email verification | - | Screenshot |
| D11 | Profile completeness in Settings, never blocking | Says why details matter | A forced profile would lose guests | 100 %: the card disappears | `profileStatus.test.ts` |
| D12 | "Your data" shows real counts and exactly who can see what | Trust needs facts | "Nobody can see your data" would be untrue: support sees profile fields and counts | Offline: "Shown when online" | Browser check |
| D13 | No new Profile screen | Settings already is that screen | Duplicate screens | - | - |
| D14 | No client delete of points, even on in-app account deletion | A deleted ledger entry could be claimed again | - | Leftover documents after a fallback delete (P3, documented) | Rules test |
| D15 | Translations by the assistant, marked as needing native review | English for 41 to 86 % of the app is worse for people who cannot read it | Waiting for reviewers leaves users with English | A wrong word: the reviewer pass is listed as open | `locales.test.ts` |
| D16 | "Free Launch", plans and prices not changed | They are live settings and business decisions | Changing them needs the owner | - | - |
| D17 | No health-conditions field | Needs a clinical and privacy decision | - | - | - |
| D18 | Onboarding keeps its language step | A second person on the same phone | Removing it saves one tap; candidate for later | - | - |

## Disagreements between viewpoints

| Topic | View A | View B | Decision |
|---|---|---|---|
| Verify-email notice position | Growth: top of Home | Usability: after today's numbers | B on phones |
| Activity goal | Health data: one definition (daily use minus rest) | Behaviour: must be reachable without a watch | Two definitions by source, explained on the card |
| Reminder history | Product: show every scheduled reminder | Data quality: show only what was shown | Only what was shown |
| Staff visibility wording | Marketing: "only you" | Privacy: say exactly what support sees | Exact wording |
| Translating without reviewers | Localization QA: wait | First-time user: any Telugu beats English | Translate now, review open |
