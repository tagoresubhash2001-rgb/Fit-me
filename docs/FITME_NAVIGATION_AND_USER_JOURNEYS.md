# FitMe navigation and user journeys

23 December 2026. Every journey below was started from its real entry point. "Run" means the assistant drove a real Chrome browser or the Android 16 emulator against the Firebase emulators; no person with a phone took part.

## Navigation map

```
Choose your language (first run) -> Sign in -> Onboarding -> Home
Home -> Food | Health (Water, Weight, Sleep, Steps, Heart, Progress) | Workouts | Planner | Store
Header: Upgrade -> Plans   Bell -> Notifications (sheet) -> Reminder settings   Avatar -> Settings
Health header: Blood sugar | Medicines        Workouts: Timer | GPS walk | Yoga | Breathing
Settings: Profile (edit) | Preferences | Devices | Permissions | Reminders | Care team | Your data | Privacy | Help | Stories
Phone Back button: closes the open sheet -> one screen back -> FitMe to the background
```

## The 30 journeys

| # | Journey | Result | Evidence |
|---|---|---|---|
| 1 | First-time user | PASS | `journeys.cjs` (five languages), Android emulator run |
| 2 | Returning user | PASS | `journeys.cjs` "sign out and back in"; `guest-auth.cjs` session kept after reload |
| 3 | Incomplete profile | PASS | `journeys.cjs` "incomplete profile", "completing the profile" |
| 4 | No health permissions | PASS (web: not available is said plainly) | `health.cjs`, Settings permissions list |
| 5 | Partial permissions | PASS on the emulator (21 Dec): one permission removed keeps the connection and offers "allow more" | `FITME_HEALTH_CONNECT_AUDIT.md` |
| 6 | All supported permissions | PASS on the emulator (21 Dec) with test records | same |
| 7 | No wearable | PASS | Phone step counter path and manual entry (`health.cjs`); empty states (`journeys.cjs`) |
| 8 | Supported wearable | BLOCKED | No watch. Emulator with test records only |
| 9 | Poor internet | PARTIAL | Offline and reconnect tested; a slow, lossy network was not simulated |
| 10 | No internet | PASS | `journeys.cjs` "no internet": entry shown at once, in the database after reconnecting |
| 11 | Telugu | PASS | `journeys.cjs`: 0 English words left on Home, Food, Water, Heart |
| 12 | Tamil | PASS after fix D-09 | same; sideways scrolling on Food fixed |
| 13 | Hindi | PASS | same |
| 14 | Kannada | PASS with remainder | same; plan words translated; less-used screens still partly English |
| 15 | Malayalam | PASS with remainder | same |
| 16 | Low-end Android phone | BLOCKED | No device |
| 17 | Large display | PASS | `web-app.cjs` at 1440, 1024, 768 px; axe at iPad and desktop sizes |
| 18 | Accessibility settings on | PARTIAL | Keyboard-only and axe pass; real screen reader and large system text not tested |
| 19 | Denies notifications | PASS | `journeys.cjs`: Settings says notifications are off; the rest works |
| 20 | Disconnect a device | PARTIAL | Button exists and was seen; not pressed on the emulator |
| 21 | Export data | PASS | `offboarding.cjs` (JSON and CSV) |
| 22 | Delete account | PASS | `offboarding.cjs` |
| 23 | Logs the same food again | PASS | `food-log.cjs` "recent food is offered and favourites are kept" |
| 24 | Edits earlier entries | PASS | `food-log.cjs`, `features-21.cjs` |
| 25 | Changes health goals | PASS | `journeys.cjs`: activity level raised, calorie target rose |
| 26 | Changes language | PASS | `journeys.cjs`: stays after reload and after signing in again |
| 27 | No measurements available | PASS | `journeys.cjs`: heart and stress tiles show words, no numbers |
| 28 | Old or delayed watch data | PASS in logic | Reading older than 24 hours is labelled "Historical" (`heart` tests, `food-log.cjs` heart step); points also look at yesterday for late data |
| 29 | Interrupted operation | PARTIAL | Offline write queue tested; closing the app in the middle of a save was tested for walks earlier (`qc-walks.cjs`), not for food |
| 30 | Signs out and back in | PASS | `journeys.cjs` |

Totals: 22 PASS, 5 PARTIAL, 3 BLOCKED (8, 16 and the device half of others).

## Defects these journeys found

D-04 (Home order), D-05 and D-06 (Android battery tip), D-09 (Tamil Food screen width), D-10 (dead button), D-12 (list markup). All fixed and re-run; see `FITME_BUG_AND_DEFECT_REGISTER.md`.

## Recovery

| Situation | What the person can do |
|---|---|
| Wrong language chosen | Language menu on the sign-in screen; Settings > Language later |
| Wrong amount logged | Edit or delete with undo |
| Offline | Entries are kept and sent later; a notice says "offline" |
| Notifications refused | Settings explains and offers the system setting |
| Server not reachable | Points simply do not arrive yet; logging is unaffected; export and delete have an in-app fallback |
