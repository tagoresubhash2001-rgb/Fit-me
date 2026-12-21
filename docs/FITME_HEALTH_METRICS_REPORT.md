# FitMe health metrics report

21 December 2026. Commits `e7fa668`, `1506c95`, `003bce9`. Screen: Health > Heart. Status: INTEGRATION VERIFIED (Chrome with test data, Android 16 emulator with
real Health Connect). Real watch: AWAITING HARDWARE VERIFICATION.

| Metric | Where it comes from | Label |
|---|---|---|
| Latest heart rate | The newest single reading, with time and device | Measured |
| Resting, average, lowest, highest | Day summary from the phone's health store | Device-derived |
| Heart rate by hour (last 2 days) | Hour summary | Device-derived |
| Workout heart rate | Readings between start and end of each of the 10 newest workouts | Device-derived |
| Heart rate variability, breathing rate, blood oxygen | Average of the day's readings | Device-derived |
| Blood pressure | Newest pair of the day | From the device |
| Sleep and stages | Sleep records; awake time is not counted as sleep | Device-derived or manual |
| Steps, distance, exercise time | One source per day, so two devices are not added together | Device-derived or manual |
| Active energy | From the device, else calculated from activity, time and weight | Device-derived or Estimated |

## Is it live?

FitMe never says "live", because the phone's health store is not live.

| State | When |
|---|---|
| Latest recorded | Newest reading is up to 24 hours old |
| Historical | Older than 24 hours |
| Unavailable | No reading. The screen says how to connect; it shows no number |

## Safety

- Impossible values are dropped (for example a heart rate under 25 or over 250).
- No diagnosis. The wellness notice stays on the card.
- Health values are not written to logs.

## Tests

`healthSync.test.ts`, `timezone.test.ts`, `wearables.test.ts`; e2e `health.cjs` 4/4, `food-log.cjs` "a reading shows its time, source and Latest recorded, never
live", `sync.cjs` OK (data from the phone appears on the web after about 1 second in the emulator).

## Limits

Heart rate during a workout is read only for the 10 newest workouts, to keep sync short. HRV on Android and iPhone use different methods, so the two
are not comparable for a person who changes phones.
