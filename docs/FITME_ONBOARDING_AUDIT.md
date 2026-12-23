# FitMe onboarding audit

23 December 2026. Checked in Chrome at phone size and on the Android 16 emulator.

## The path of a new person

| # | Step | Needed? | Can skip | Found | Action |
|---|---|---|---|---|---|
| 0 | Choose your language | Once per device | Continue keeps the phone's language | Did not exist; the language was a corner menu | New screen (`FITME_LOCALIZATION_ARCHITECTURE.md`) |
| 1 | Sign in or create an account | Yes | - | Error messages were English in all five Indian languages | Translated (45 texts) |
| 2 | Welcome and language | - | Next | Kept (second person on the same phone) | - |
| 3 | Email for messages | Optional | Next | Clear that it is not a login | - |
| 4 | Consent: health data and privacy policy | Yes, both boxes | No | Texts were English in Telugu, Tamil, Hindi | Translated |
| 5 | About you: date of birth, sex, height, weight, target | No | "Skip for now" gives general targets | Errors were English | Translated |
| 6 | Goal | No | Skip | - | - |
| 7 | Food preferences and allergies | No | Skip | - | - |
| 8 | Routine | No | Skip | - | - |
| 9 | Country, region, coach | No | Skip | - | - |
| 10 | Your targets | - | Start | Formula named; BMI band explained | Translated |

## Findings

| Finding | Severity | Status |
|---|---|---|
| On Android a battery tip in English covered the language list and part of Continue on first start | P2 | Fixed: the tip waits until a language is chosen. Seen fixed on the emulator |
| On Android the same tip overlapped the coach button | P3 | Fixed (drawn above it) |
| After skipping, the person is told the targets are general, on Home and now in Settings with what is missing | - | Improved (profile completeness) |
| 9 steps is long for someone who fills in everything | P3 | Not changed: every profile step can be skipped, and removing steps is a design decision |
| The step counter says "Step 1 of 9" before sign-up is even finished for the language step | - | Not an issue: it starts after sign-in |

## Checks

- e2e helpers run the full path (all fields) and the skip path in every script.
- `e2e/journeys.cjs`: language first in five languages; an incomplete profile is usable; completing the profile later makes the targets personal.
- Android emulator: language screen first, Telugu sign-in, account created, onboarding skipped, Home shown.
- Events `onboarding_started` and `onboarding_completed` (skipped yes / no) now exist to measure drop-off.

## Open

- Sign-up by mobile number and by Google was not exercised here (needs real services).
- Onboarding in Kannada and Malayalam: about 30 of the less common texts are still English.
