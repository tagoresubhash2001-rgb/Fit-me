# FitMe security and data audit

21 December 2026. Covers this branch against `19999a1`. Full earlier audit: `FITME_SECURITY_AUDIT.md`.

| Check | Result |
|---|---|
| Security rules changed | One: `favoriteFoods` joins the existing owner-only list. Nothing loosened |
| Rules tests (Firestore and Storage emulator) | 84 of 84 pass, including: another user cannot read or write watch data, hourly heart rate, blood pressure or device settings |
| Sign-in | Not changed, apart from cleaning up the new food history when a person signs out |
| Secrets in the change | None found by a search for keys and private-key text |
| Logging | No new logging in the app or server code |
| Data sent to other companies | None new. Voice uses the phone's own speech service, which may use the internet (Google or Apple) |
| New packages | None |
| Server checks on AI and plan limits | Not changed |
| Repeat sync | Fixed record ids, so a second sync updates instead of adding |
| Copying meals | One all-or-nothing write |
| Export and account deletion | `favoriteFoods` included. e2e `offboarding.cjs` 4/4 |

## Database changes

| Place | Change | Migration |
|---|---|---|
| `users/{uid}/favoriteFoods` | New | None |
| `foodLogs` | Optional `mealId`, `mealName` and amount details | None |
| `healthDaily` | Optional hourly heart rate, blood pressure, height, stages | None; filled by the next sync |
| `workoutLogs`, `sleepLogs` | Optional distance, heart rate, device | None |
| `settings/devices` | `sources` | None |
| `foods`, search index | 76 dishes, names, 4,944 carbohydrate repairs | Seed run, tried on the emulator only. NOT run on production |

## Open risks

| Risk | Level | Note |
|---|---|---|
| Packages with known issues: app 7 high and 3 moderate, functions 9 moderate | Medium | All were there before. They come from the Firebase packages. The high ones trace to `@grpc/grpc-js`. Updating Firebase needs its own test round |
| App Check not enforced | Medium | From earlier reports; not checked again |
| Diary entries saved with 0 g carbs | Medium for people with diabetes | See `FITME_NUTRITION_ACCURACY_REPORT.md` |
| IFCT 2017 data in a commercial app | Check | Ask for the terms of use before launch |
