# FitMe existing architecture (as found)

21 December 2026. Code read: `19999a1` (version 2.12.11, the live branch `ccr-e653337b-g4rwtg`). The brief names 2.1.0 as the
baseline; the live version is 2.12.11, so that is what was audited. Longer description: `FITME_ARCHITECTURE.md` and
`FITME_DATA_MODEL.md`. This page records what the repair work had to fit into.

## Layers

| Layer | What exists | Where |
|---|---|---|
| App | React 19, TypeScript, Vite, Tailwind 4, Zustand, i18next (12 languages) | `src/` |
| Phone shells | Capacitor 8, Android and iOS projects | `android/`, `ios/` |
| Pure logic | Calculators, units, dates, plans | `src/domain/` |
| Data access | One module per subject; Firestore with offline cache | `src/data/` |
| Server | Cloud Functions 2nd generation: food search, barcode, AI, billing, admin, account | `functions/src/` |
| Database | Firestore, owner-only data under `users/{uid}/...` | `firestore.rules` |
| Files | Storage, including the compressed food search index | `storage.rules`, `catalog/foods-index.json.gz` |
| Health | `@capgo/capacitor-health` for Health Connect and Apple Health; own step counter plugin | `src/data/healthSync.ts`, `src/data/steps.ts` |

## One source of truth per subject

| Subject | Canonical place | Kept after this work |
|---|---|---|
| Profile | `users/{uid}` | Yes |
| Food catalogue and aliases | `foods` (built by `build-foods.ts`, written by `seed-foods.ts`) | Yes, no second catalogue |
| Food search | Server index in `searchFoods` | Yes, repaired in place |
| Micronutrients | `foodMicros` | Yes |
| Diary and meal history | `users/{uid}/foodLogs` | Yes. History is a view of these records, no copy |
| Saved meals, recipes, own foods | `savedMeals`, `recipes`, `customFoods` | Yes |
| Favourites | none existed | **New** `users/{uid}/favoriteFoods` |
| Health days | `users/{uid}/healthDaily`, one record per day per platform | Yes, more fields |
| Device connection | `users/{uid}/settings/devices` | Yes, plus `sources` |
| Workouts, sleep, weight, glucose | `workoutLogs`, `sleepLogs`, `weightLogs`, `glucoseLogs` | Yes |

## Release path (important)

- A push to `ccr-e653337b-g4rwtg` or `main` starts the deploy to the live Firebase project `fit-me1`.
- A change of `android/app/build.gradle` on that branch also publishes an Android build.
- The food catalogue is **not** part of any deploy workflow. It needs its own seed run.
- This work is on `feature/master-audit-repair`, local only. Nothing was pushed or deployed.
