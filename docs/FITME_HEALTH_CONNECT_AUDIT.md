# FitMe Health Connect audit

21 December 2026. Commits `e7fa668`, `1506c95`, `d0abbe7`. Status: INTEGRATION VERIFIED on an Android 16 emulator with records written by a small
test app. Real watches: AWAITING HARDWARE VERIFICATION. Apple Health: IMPLEMENTED in code, BLOCKED for testing (no full Xcode here).

FitMe already had one Health Connect connection. It was repaired; no second one was made. FitMe asks for 16 read permissions and no write permission.

## Same records, live code and new code

One day of known records was written into Health Connect. Both versions of the app then connected and synced.

| Record written | Live code 2.12.11 | This branch |
|---|---|---|
| Newest heart rate: 66 at 9:25 PM | **95 at 9:30 AM (wrong)** | 66 at 9:25 PM |
| Heart rate variability 40 and 60 ms | missing | 50 ms |
| Blood oxygen 97 % (60 readings) | missing | 97 % |
| Breathing rate 14.5 | missing | 14.5 |
| Total energy 2,100 kcal | missing | 2,100 kcal |
| Blood pressure 118/76, height 172 cm | missing | 118/76, 172 cm |
| Night 12:30 AM to 7:00 AM with 30 min awake | 390 min asleep | 360 min, with stages: light 150, deep 90, REM 120, awake 30 |
| Run 40 min, 5.01 km, heart rate 150 average, 160 highest | name, time and energy only | also distance, average, highest, start time and device |
| Steps 3,210, resting heart rate 58, range 61 to 160 | correct | correct |

## The 14 workflow steps

| Step | Status | Evidence |
|---|---|---|
| Detect Android and Health Connect | INTEGRATION VERIFIED | Emulator |
| Check, explain and request permission | INTEGRATION VERIFIED | Emulator. The 45-second limit that ended a slow first connection is now 5 minutes |
| Read allowed records | INTEGRATION VERIFIED | Table above |
| Show status, last sync and which app sent data | INTEGRATION VERIFIED | "Data received from: Test Watch 1" |
| One permission removed | INTEGRATION VERIFIED | Stays connected, offers "allow more" |
| All permissions removed | INTEGRATION VERIFIED | Shows "Not connected" |
| Missing data | INTEGRATION VERIFIED | Empty state, no made-up numbers |
| Sync failure message | BUILD VERIFIED | Unit tests |
| Reconnect, disconnect, help steps | IMPLEMENTED | Seen on screen; disconnect was not pressed on the emulator |

## Limits

- Android 9 to 13 need the Health Connect app from Google Play. Not tested.
- Sync runs when the app opens or "Sync now" is pressed. It is not live.
- Health Connect gives an app 30 days of history before the first permission.
- **Before release:** blood pressure and height are new permissions, so the Health apps declaration in Play Console must be updated.
