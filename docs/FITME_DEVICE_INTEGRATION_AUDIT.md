# FitMe device integration audit

23 December 2026. Device work was done in 2.13.0; details and sources are in `FITME_HEALTH_CONNECT_AUDIT.md` and `FITME_WEARABLE_COMPATIBILITY.md`. This page records what was re-checked now and what is still not proven.

| Item | Status | Evidence |
|---|---|---|
| Health Connect connect, read, sync, revoke (Android 16 emulator, test records) | INTEGRATION VERIFIED (21 Dec) | `FITME_HEALTH_CONNECT_AUDIT.md` |
| App starts, signs up and syncs data on the Android 16 emulator with this branch | INTEGRATION VERIFIED (23 Dec), 6 of 6 | language screen, sign-up, Home, points from the server, notification list, phone Back button, Settings |
| Phone Back button | Closes the open sheet, then goes one screen back, then puts FitMe in the background (process stays alive) | Emulator run; `backButton.test.ts` |
| Device list says "Data received" only after real records | Unchanged | `health.cjs` |
| Device texts in Kannada and Malayalam | Translated (77 texts) | `locales.test.ts` |
| Any real watch, ring or phone | AWAITING HARDWARE VERIFICATION | none available |
| Apple Health, iPhone app | BLOCKED | no full Xcode on this Mac |
| Bluetooth direct to a watch | NOT STARTED, and not planned: FitMe reads the phone's health store | - |
| Vendor clouds (Google Health API, Garmin, WHOOP, Oura) | NOT STARTED | need the owner's accounts and, for Google, a paid yearly assessment |
| Google Fit | Excluded | being shut down |

## Events added

`device_connection_started` and `device_connection_completed` (granted / denied / unavailable), so the team can see how many people try to connect and how many succeed. No device name or reading is sent.

## Reminder for release

Version 2.13.0 added blood pressure and height to the Health Connect permissions. The Play Console health declaration must list them (owner action; not verified here).
