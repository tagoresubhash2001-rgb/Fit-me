# FitMe growth and retention review

23 December 2026. The aim is lasting value for the person, not screen time. No advertising service is involved, and no health value leaves the app through these events.

## The funnel, and the event that measures each step

| Step | Event | Labels (fixed lists only) | Where it is sent |
|---|---|---|---|
| Starts onboarding | `onboarding_started` | - | Onboarding opens |
| Finishes onboarding | `onboarding_completed` | `skipped`: yes / no | Profile saved |
| First and later food logs | `food_logged` | `method` (reserved; not filled yet) | A food entry is saved |
| Reuses earlier food | `food_repeated` | - | Recent, favourite, past meal or copy |
| Logs water | `water_logged` | - | A water entry is saved |
| Reaches a daily goal | `daily_goal_completed` | `goal`: water / steps | The server confirms the goal (with the points) |
| Tries to connect a watch | `device_connection_started` | - | Connect is pressed and the health store exists |
| Result of connecting | `device_connection_completed` | `result`: granted / denied / unavailable | The system screen closes |
| Opens notifications | `notification_opened` | `kind`: list / reminder | Bell opened, or a reminder tapped |
| Earns points | `points_earned` | - | The server awarded points |
| Changes language | `language_changed` | `language` code | Language screen, Settings |

Day 1, day 7 and day 30 retention come from Firebase Analytics' own first-open and session data; no extra event is needed.

## Privacy rules (enforced in code, `src/lib/track.ts`, 4 unit tests)

- Only these event names exist. A label that is not on an event's list is dropped; a value that is not on the label's fixed list is dropped. Free text, food names, amounts and readings therefore cannot be sent, even by mistake.
- Nothing is sent in the emulators or when Analytics is not configured.
- Not verified here: that events arrive in the live Analytics console (needs a release). Status: IMPLEMENTED, BUILD VERIFIED.

## Findings

| Finding | Effect on the funnel | Action |
|---|---|---|
| People who cannot read English met English sign-in errors and onboarding questions | Drop-off before the first log | Language screen first; texts translated |
| Home opened with three notices before the calorie card | First food log delayed | Calorie card first on phones |
| Bell hidden when empty; reminders left no trace | Notification value unclear | Notification centre |
| No reason to come back apart from the diary itself | Weak day-7 habit | Points with a humane weekly rule; no pressure mechanics |
| "Free plan", "Upgrade", "Pro" shown although the brief says everything is free | Mixed message | Owner decision; live "Free Launch" switch not changed |

## Rejected growth tactics

Countdown offers, streak-loss warnings, notification bursts for inactive users, share-to-unlock, points for inviting contacts. Each trades trust for a short-term number.

## Open

- `food_logged` does not yet say how the food was found (search, voice, photo). The label exists; filling it needs a small change at each entry point.
- A consent or opt-out switch for product events does not exist. The events hold no personal or health data, but an opt-out is a reasonable next step and needs the owner's decision on wording.
- First health insight and referral are not defined as product steps yet.
