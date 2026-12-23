# FitMe localization

23 December 2026. Branch `feature/product-review`. Translations in this work were written by the assistant, not by native reviewers. A native reader should check them before a wide launch, medical texts first.

## How it works (unchanged)

- i18next with one JSON file per language in `src/locales/`. English ships with the app; each other language is downloaded when it is chosen.
- A missing text falls back to English. This is why gaps were hard to see: nothing breaks, the person simply reads English.
- `src/locales/locales.test.ts` fails the build when a translation uses an unknown key, different placeholders or an emoji.
- 12 languages: English, Hindi, Telugu, Tamil, Kannada, Malayalam, Spanish, Portuguese, French, German, Arabic (right to left), Indonesian.

## New: language before anything else

| Before | Now |
|---|---|
| The sign-in screen opened in the phone's language with a small menu in the corner, labelled by an icon | A new device first shows "Choose your language": 12 large buttons, each written in its own script, the phone's language already selected |
| | The heading and the button change to the chosen language at once, so the person sees the effect before continuing |
| | Asked once per device. The choice made in Settings or in onboarding also counts. Changing it later: Settings > Language |

Files: `src/features/auth/LanguageFirst.tsx`, `src/lib/i18n.ts` (`languageChosen`, `markLanguageChosen`).
Tests: `LanguageFirst.test.tsx` (2), and a browser run with the phone set to Telugu: Telugu preselected, Tamil heading after choosing Tamil, sign-in buttons in Telugu after Continue, not asked again after a reload, no sideways scrolling.

**Decision recorded:** the first step of onboarding still offers the language. It is kept because a second person may sign in on a phone where someone else chose the language. It costs one tap and is a candidate for removal later.

## Coverage (texts with a translation, of 2,397)

| Language | Before (2.13.0, of 2,315) | Now | Still English |
|---|---|---|---|
| Telugu | 1,373 (59 %) | 1,997 (83 %) | 400: yoga poses and instructions (272), the plan builder (128) |
| Tamil | 1,368 (59 %) | 1,992 (83 %) | 405: the same, plus 5 older gaps |
| Hindi | 1,373 (59 %) | 1,997 (83 %) | 400: the same |
| Kannada | 329 (14 %) | 1,500 (63 %) | 897: yoga, plan builder, plans, planner, stories, reports, coach, GPS route, progress photos and others |
| Malayalam | 329 (14 %) | 1,500 (63 %) | 897: the same |
| Arabic | 1,151 | 1,155 | about 1,240 |
| Spanish, Portuguese, French, German, Indonesian | 998 each | 1,002 each | about 1,395 each |

What was English before and is translated now, for all five Indian languages: sign-in errors, password reset, onboarding questions and errors, weight, sleep, steps, workouts, timers, blood sugar (including the urgent-care messages), medicines, updater, battery advice, FitMe Points, notifications, Your data, profile completeness, the calorie rings. For Kannada and Malayalam also: the sign-in buttons, food logging, water, heart, permissions, devices and watches, reminders, voice and photo food logging.

## Open

| Item | Severity | Note |
|---|---|---|
| Yoga and plan builder in Telugu, Tamil, Hindi | P2 | 400 texts each; long instruction texts, best done with a reviewer |
| Kannada and Malayalam remaining 897 | P2 | Mostly less-used screens |
| Native review of every translation | P2 | Medical wording first |
| Website (`site.en.json`) and admin panel are English only | P3 | Unchanged |
| "Workouts" wraps to two lines in the Telugu bottom bar at 360 px | P3 | Unchanged |
