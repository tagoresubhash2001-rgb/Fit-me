# FitMe profile, permissions and data transparency

23 December 2026. Status: INTEGRATION VERIFIED in Chrome with emulators. Phone permission prompts: unchanged, AWAITING HARDWARE VERIFICATION.

## What already existed (kept)

| Area | Found |
|---|---|
| Personal and health information | Edit profile: name, date of birth, sex, height, weight, target weight, activity, diet, allergies, goals, country, region, city, photo |
| Permissions | Settings > Permissions lists motion, location, camera, photos, microphone, health data and notifications with their state and one button each; every request is preceded by FitMe's own explanation |
| Connected devices | Health Connect / Apple Health connect, sync, manage, disconnect, what was received from which app |
| Privacy | Download JSON or CSV, "Leaving FitMe" checklist, delete account |

## Added

1. **Profile completeness** (Settings, under the profile card, only while something is missing)
   - Shows the percentage, what is missing in words, and whether the calorie and water targets are general or personal.
   - One button opens the existing edit sheet. Nothing is required to use FitMe.
   - Logic: `src/domain/profileStatus.ts`, 4 unit tests.
2. **Your data** (Settings)
   - Six groups in everyday words, each with where the data comes from and the real number of records, counted in the database at that moment.
   - Who can see it: only the person; support sees account and profile details and counts, not the records; a care team only when sharing is switched on (the card shows the current state).
   - Link to Privacy for download and deletion.
   - Offline: counts are replaced by "Shown when online"; nothing is guessed.

## Decisions

| Question | Decision | Reason |
|---|---|---|
| A new "Profile" screen? | No. Settings already holds the profile; a second screen would duplicate it | Brief: no duplicate screens |
| Force profile completion? | No | Guests may skip; general targets are labelled as general |
| Say "staff cannot see your data"? | No. The text says exactly what support can see | Admin tools show profile fields and record counts (`functions/src/admin/admin.ts`) |

## Checks

- A guest who skipped onboarding: "Your profile is 44% complete, 4 of 9 ... Still to add: date of birth, sex, height, weight, food preference"; the button opens the edit sheet.
- "Weight, water and sleep: 1 record" directly after one water entry; no JavaScript errors.

## Open

- A health-conditions field does not exist and was not added: storing conditions needs a clinical and privacy decision.
- Permission revocation while the app is open is covered for Health Connect on the emulator (earlier work), not for the other permissions.
