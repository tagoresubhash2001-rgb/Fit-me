# FitMe screen inventory

23 December 2026. Read from the router (`src/app/App.tsx`) on branch `feature/product-review`. "Checked" names the run that opened the screen in this review; details are in `FITME_UI_ELEMENT_AND_BUTTON_AUDIT.md` and `FITME_MANUAL_TEST_CASES.md`.

## Member app (`/app/...` on the web, the whole app on phones)

| # | Screen | Path | Purpose | Main actions | Changed in this work | Checked |
|---|---|---|---|---|---|---|
| 1 | Choose your language | first run, before sign-in | Pick the language before reading anything | 12 languages, Continue | New | Unit, browser (Telugu), Android emulator |
| 2 | Sign in | signed out | Google, mobile number, email | Sign in, create account, reset password | Language screen comes first; texts translated | e2e `guest-auth`, Android emulator |
| 3 | Onboarding (9 steps) | after first sign-in | Language, optional email, consent, body details, goal, food, routine, region, targets | Next, Back, Skip | Texts translated; events | e2e helpers, journeys |
| 4 | Home | `/` | Today at a glance | Log food, add water, open any area | Dual ring, order on phones, Points tile | e2e `engage`, journeys, Android emulator |
| 5 | Food diary | `/food` | Log and review meals | Add (search, scan, barcode, say), edit, copy, history | Texts translated | e2e `food-log` |
| 6 | Planner | `/planner` | Day, week, month plan | Add items, mark done | - | UI audit |
| 7 | Plan builder | `/planner/create` | Meal and fitness plans from rules | Create, edit, save | - | e2e `plans` |
| 8 | Health: Water | `/health/water` | Water against the goal | +, −, presets, own amount, goal, history | Texts translated | e2e `engage`, UI audit |
| 9 | Health: Weight | `/health/weight` | Weight and measurements | Log, edit, trend | Texts translated | UI audit |
| 10 | Health: Sleep | `/health/sleep` | Sleep log and stages | Log, edit | Texts translated | UI audit |
| 11 | Health: Steps | `/health/steps` | Steps, sources, trends | Add by hand, count on this phone | Texts translated | e2e `health` |
| 12 | Health: Heart | `/health/heart` | Heart rate, HRV, workout heart rate, stress | Range | Texts translated (Kannada, Malayalam) | e2e `health`, journeys |
| 13 | Health: Progress | `/health/progress` | Streaks, badges, week summary, photos | - | Texts translated | UI audit |
| 14 | Workouts | `/workouts` | Log, timer, GPS walk, library | Start, save | Texts translated | e2e `timer`, `exercises` |
| 15 | Yoga | `/yoga` | Guided sessions | Start, safety check | Not translated (open) | e2e `yoga` |
| 16 | Breathing | `/breathe` | Calm breathing exercise | Start, stop | - | UI audit |
| 17 | Blood sugar | `/glucose` | Readings, own targets, export | Add, edit, export | Texts translated | e2e `care` |
| 18 | Medicines | `/medicines` | Prescriptions, doses, reminders | Add, taken, skip | Texts translated | e2e `care` |
| 19 | Store | `/store` | "Coming soon" and waiting list | Join, leave | - | UI audit |
| 20 | Settings | `/settings` | Profile, preferences, devices, permissions, reminders, care team, your data, privacy | Edit, connect, export, delete, sign out | Profile completeness, Your data | journeys, Android emulator |
| 21 | Plans | `/plans` | Plan status | - | Not changed (owner decision) | e2e `plans` |
| 22 | Stories | `/stories` | Testimonials | Submit, withdraw | - | UI audit |
| 23 | Help | `/help` | Help and contact | Send message | - | UI audit |
| 24 | AI hub | `/ai` | Coach and AI tools | - | - | UI audit |

Shared, on every screen: header (logo, upgrade, **notification bell**, avatar), bottom bar (Home, Planner, Health, Workouts, Store), coach button, offline notice, live-activity pill.

Sheets opened from screens: add food, say your meal, scan, barcode, edit entry, notifications, FitMe Points, edit profile, edit target, permission explanation, sign-out confirmation, delete confirmation.

## Website (web only)

Home, Features, How it works, Download, About, FAQ, Pricing, Contact, Privacy, Terms, Refund, Delete account, published pages (`/p/...`), email action page, not-found page. English only. Not changed in this work; the release gate `e2e/render-check.cjs` opens the home page and the app entry.

## Admin (`/admin`, staff only)

25 pages (overview, users, finance, plans, coupons, content, foods, notifications, features, settings, support, releases, admins, logs, clients and more). Not changed and not re-tested in this work; last evidence is in `FITME_ADMIN_RBAC.md`.
