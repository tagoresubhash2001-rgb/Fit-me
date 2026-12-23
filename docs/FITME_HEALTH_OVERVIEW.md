# FitMe health overview

23 December 2026. The Health area was extended in 2.13.0 (`FITME_HEALTH_METRICS_REPORT.md`). This review checked that every part exists, is honest about its source, and is reachable.

| Part | Path | Shows | Source label | Empty state | Checked |
|---|---|---|---|---|---|
| Water | Health > Water | Total against goal, entries, history | Manual | "No water logged today" | `engage.cjs` |
| Weight | Health > Weight | Latest, 7-day average, change, measurements | Manual or device | Prompt to log | UI audit |
| Sleep | Health > Sleep | Duration, stages when the watch sends them, 7-night average | Manual or Device-derived | Prompt to log | UI audit |
| Steps | Health > Steps | Count, sources, hourly, trends | Device-derived, This phone or Manual; one source per day | "No steps for today yet" | `health.cjs` |
| Heart | Health > Heart | Latest reading with time and device, resting, average, range, hourly, workout heart rate, HRV, stress | Measured / Device-derived; "Latest recorded" or "Historical", never "live" | "No heart rate yet" with how to connect | `health.cjs`, `journeys.cjs` |
| Body and recovery | Health > Heart | Blood oxygen, breathing rate, blood pressure, body fat | Device-derived | "Not available from your device" | `health.cjs` |
| Progress | Health > Progress | Streaks, badges, week summary, photos | - | "Every day counts" | UI audit |
| Blood sugar | Health header | Readings, own targets, urgent-care guidance | Manual or device | "No readings yet" | `care.cjs` |
| Medicines | Health header | Doses as prescribed | Manual | "No medicines added" | `care.cjs` |
| Home summary | Home | Calories with dual ring, water, steps, workout, sleep, heart, stress, weight, points | as above | each tile says "No ... yet" | `journeys.cjs` "no invented numbers" |

## Rules confirmed again

- A tile without data shows words, never a number (`journeys.cjs`: heart and stress tiles contain no figure for a new account).
- The activity ring has a goal only from the person's own targets.
- Urgent-care texts for very low and very high blood sugar are now in Telugu, Tamil, Hindi, Kannada and Malayalam (they were English). They tell the person to follow their doctor's plan and when to get help; they give no dose.

## Open

- Real watch data: AWAITING HARDWARE VERIFICATION (emulator only so far).
- Weekly reflection: NOT STARTED.
- The translated medical texts need a native, medically aware reviewer before launch.
