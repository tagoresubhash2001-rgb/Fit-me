# FitMe repository discovery

23 December 2026. Nothing was assumed from earlier notes; the state below was read from the repository and GitHub on this date.

| Item | Found |
|---|---|
| Repository | github.com/tagoresubhash2001-rgb/Fit-me (public) |
| Default and deploy branch | `ccr-e653337b-g4rwtg` at `df8f041` |
| Version | 2.13.0 (web and Android, released 21 December 2026) |
| Working branch for this review | `feature/product-review`, cut from `df8f041`, local only |
| Open pull requests | One older: "Android: signed AAB in release, debug APK artifact in CI" (not part of this work) |
| App | React 19, TypeScript, Vite, Tailwind 4, Zustand, i18next; Capacitor 8 shells for Android and iOS |
| Server | Firebase Cloud Functions (2nd generation), Firestore, Storage, Auth; project `fit-me1` |
| Tests | Vitest (app and functions), Firestore and Storage rules tests, emulator integration tests, 40+ Playwright scripts in `e2e/`, Android emulator scripts in `e2e/android/` |
| Release path | A push to the default branch deploys the website, rules and changed functions to the live project. A change of `android/app/build.gradle` there builds, tests and publishes the Android app and notifies users. A pull request into the default branch publishes a temporary website preview |
| Not in any workflow | The food catalogue seed |

## Source layout

`src/app` shell and router · `src/features/<area>` screens (23 areas) · `src/components/ui` shared pieces ·
`src/domain` pure logic · `src/data` Firestore access · `src/locales` 12 languages · `functions/src` server ·
`tests/rules`, `tests/integration` · `e2e` browser and Android scripts · `docs` reports.

## Baseline checks before any change (on `df8f041`)

| Check | Result |
|---|---|
| App lint and types | clean |
| Functions lint and types | clean |
| Emulators (Auth, Firestore, Functions, Storage) | start; seed loads 173 reference documents |

## Things found that shaped the work

1. Text coverage: Telugu, Tamil and Hindi had 59 % of the app's texts, Kannada and Malayalam 14 %. Everything else was shown in English without any warning.
2. The notification bell was hidden when empty and reminders left no history.
3. No points or rewards code existed.
4. The calorie card had one ring; burned energy was a number only.
5. Profile, permissions, export and deletion already existed in Settings.
6. Plans and prices exist in code behind a live "Free Launch" switch. The brief says everything must stay free; that switch is a live setting and was not touched.
7. The brief refers to "the original detailed requirements supplied in this task" for 27 features. Only their titles were supplied; the owner was asked for the detailed text.
8. The live food list still needs its separate update (0 g carbohydrate in up to 4,944 foods); it waits for a GitHub permission step by the owner.
