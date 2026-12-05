# FitMe health tracking (Phase 5, version 2.7.0)

FitMe shows health numbers. It never makes them up. Every number on screen carries one of four labels
(`src/domain/provenance.ts`):

| Label shown | Meaning | Example |
|---|---|---|
| Measured | Read directly by a sensor at that time | A heart-rate sample |
| Device-derived | Worked out by the watch or the health app | Daily steps, resting HR, HRV, sleep stages |
| Estimated | Worked out by FitMe | Distance from steps and height, calories from MET, heart-rate zones, BMI |
| Manual entry | Typed in by the user | A step count added by hand |

The label also shows the source (for example "Health Connect") and the date.

If a device does not provide a metric, the app says **"Not available from your device"**. It never shows a zero or a
guess.

## Where things are

| Area | Screen | Code |
|---|---|---|
| Steps today, goal ring, source | Health → Steps | `src/features/health/BodyPanels.tsx` (`StepsPanel`) |
| Step trends: daily average, total, best day, days at goal, goal streak, distance, active time, today by hour | Health → Steps | `src/features/health/StepTrends.tsx`, `src/domain/steps.ts` |
| Heart rate: resting, average, range, 7-day trend, HRV vs. your usual, zones | Health → Steps | `src/features/health/HeartRateCard.tsx`, `src/domain/heart.ts` |
| Body and recovery: resting HR, HRV, SpO2, breathing rate, wrist temperature, active energy, exercise minutes, sleep, body fat, weight, BMI | Health → Steps | `src/features/health/HealthMetricsCard.tsx` |
| Sleep: duration, times, quality, stages (from the health app) | Health → Sleep | `SleepPanel` |
| Bedtime reminder, walk reminder | Settings → Reminders | `src/domain/reminders.ts` |
| Devices, permissions, sync history | Settings → Connected devices | `src/features/settings/ConnectedDevices.tsx` |

## Rules per metric

- **Steps:**
  - One source per day, never added together (see `FITME_WEARABLE_INTEGRATION.md`).
  - Manual entries are labelled "Manual entry".
  - "Today by hour" appears only when Health Connect or Apple Health gives hourly data.
- **Distance:**
  - Uses the health app's figure ("Device-derived") when there is one.
  - Otherwise FitMe works it out as steps × stride, where stride = 0.415 × height ("Estimated").
  - Shown in miles when the user's height unit is ft/in.
- **Active time:**
  - Exercise minutes from Apple Health.
  - Health Connect has no such record, so Android shows "Not available from your device".
- **Heart rate:**
  - FitMe shows the daily summary from the health app.
  - There is no "current" heart rate, because there is no live source. A live reading needs a watch app or a BLE
    strap: NOT STARTED.
- **Heart-rate zones:**
  - Max HR is estimated with the Tanaka formula (208 − 0.7 × age).
  - The five zones are 50–60 / 60–70 / 70–80 / 80–90 / 90–100 %.
  - Labelled "Estimated", with a note to see a doctor before hard exercise if you have a heart condition.
- **HRV and stress:**
  - HRV is "Device-derived".
  - FitMe compares it only with the user's own usual: the median of earlier days, needing at least 5 days.
    - Lower than 85 % of the median: "lower than your usual".
    - Higher than 115 %: "higher than your usual".
  - FitMe does **not** compute a stress score and gives no diagnosis.
  - When HRV is lower, it offers a calm breathing session (Yoga → breathing).
- **SpO2, breathing rate, wrist temperature, body fat:** shown as the health app gives them, with the date. No
  medical interpretation.
- **Sleep:**
  - Stages come from the health app.
  - Bedtime consistency (`bedtimeSpread`): the typical gap between each bedtime and your usual one, correct across
    midnight.
  - The bedtime reminder already existed. It is 30 minutes before sleep and can be changed.
- **Weight, BMI:**
  - Weight carries the label of its source.
  - BMI is worked out from the latest weight and the profile height ("Estimated").
- **Body composition:** only body fat %, when a scale or app writes it to the health platform.

## Safety wording

The card footer says:

> For general wellness only, not a medical device. Talk to a doctor about any reading that worries you.

There is no diagnosis, no treatment advice and no medication advice anywhere in these screens.

## Tests

| Kind | File | What it checks |
|---|---|---|
| Unit | `src/domain/__tests__/heart.test.ts` | Zones, HRV baseline, bedtime spread, step deduplication and summary, peak hour, hourly buckets, sync history |
| Unit | `src/domain/__tests__/reminders.test.ts` | Walk reminder off by default, skipped once the goal is met |
| Browser | `e2e/health.cjs` (in CI) | Manual steps labelled; trends; distance "Estimated"; every device metric "Not available"; watch list "Awaiting hardware check"; walk reminder switch |

Screenshots are in `docs/screenshots/phase-5/`.
