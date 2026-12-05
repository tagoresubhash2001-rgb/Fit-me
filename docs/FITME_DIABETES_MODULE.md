# FitMe diabetes module: blood glucose (Phase 6, version 2.8.0)

FitMe helps people **record** their glucose readings and share them with their doctor. It is not a medical device.

- It never diagnoses.
- It never suggests insulin or medicine doses.
- It never gives treatment instructions.

The disclaimer is shown at the top of the screen and on every PDF page.

## Where it is

| Part | Place | Code |
|---|---|---|
| Glucose screen | Health → "Glucose" button → `/glucose` | `src/features/care/GlucoseScreen.tsx` |
| Logic (units, bands, stats, CSV) | - | `src/domain/glucose.ts` (unit tested) |
| Settings (unit, target ranges) | `users/{uid}/settings/glucose` | `src/data/care.ts` |
| Readings | `users/{uid}/glucoseLogs/{id}` | owner-only Firestore rules with shape checks |
| From Health Connect / Apple Health | `glucoseLogs/device-glucose-*` | `src/data/healthSync.ts` |
| Glucose check reminders | Settings → Reminders → "Glucose check" | `src/domain/reminders.ts` |

## Features

- **Manual entry.** Each reading has:
  - a value in mg/dL or mmol/L (stored as mg/dL; 1 mmol/L = 18.0182 mg/dL)
  - context: fasting, before a meal, after a meal, any time, bedtime
  - date and time
  - optional notes

  Allowed range: 10–1000 mg/dL. Readings can be edited, and deleted with undo.
- **History.** Newest first. Each row shows its source label ("Manual entry" or "Device-derived" with the device name).
- **Charts and summary** for 7, 30 or 90 days:
  - daily average line
  - average, lowest and highest
  - share "in your target"
  - number of low and high readings

  Days without readings are left out. They are never drawn as zero.
- **Personal targets.**
  - The user types the ranges their doctor gave, per context.
  - Without a target, a reading is shown as "No target". FitMe does not decide what is high for that person.
  - General reference ranges for adults **without** diabetes are shown as information only:
    - fasting 70–99 mg/dL
    - under 140 mg/dL two hours after a meal
- **Urgent guidance.**
  - Shown for any reading below 54 mg/dL (very low, ADA level 2) or at or above 300 mg/dL (very high).
  - The message is: follow your doctor's plan, get medical help now if you have danger signs, and the emergency
    number for the user's country (112 India/EU, 911 US/Canada, 999 UK, 000 Australia).
  - It shows straight after saving, and at the top of the screen for a recent urgent reading.
  - There is no dose or treatment advice. The browser test checks the message has no dose words.
- **Export.**
  - CSV: date, time, value, unit, context, source, notes, in the user's language and unit.
  - PDF: an A4 table drawn with the app's fonts, so every language renders.
  - On the phone, both open the share sheet (for example to send to a doctor). In the browser they download.
- **Reminders.**
  - "Glucose check" at up to 6 times a day.
  - Off by default.
  - Respects quiet hours.

## CGM and device glucose

| Route | Status |
|---|---|
| Health Connect `BloodGlucoseRecord` (Android). Any meter or CGM app that writes to Health Connect. `READ_BLOOD_GLUCOSE` is declared. | IMPLEMENTED, AWAITING HARDWARE VERIFICATION |
| Apple HealthKit blood glucose (iPhone) | IMPLEMENTED in code; BLOCKED (no iOS build) |
| Dexcom developer API (official, OAuth, cloud) | NOT STARTED. It needs a Dexcom developer account and partner approval. Its availability for Indian users must be checked with Dexcom. BLOCKED on credentials. |
| Abbott FreeStyle Libre (LibreView / LibreLinkUp) | NOT STARTED. Abbott has no open public API for third-party apps. Unofficial LibreLinkUp clients are **not** used (master rule 12). |

Device readings are stored as context "Any time". Health platforms do not give a reliable meal context. Readings are
labelled "Device-derived" with the source app name.

**No CGM is shown as "live" or "connected".** Nothing has been tested with a real sensor. See
`docs/FITME_DEVICE_TEST_REPORT.md`.

## Tests

| Kind | File | What it checks |
|---|---|---|
| Unit | `src/domain/__tests__/glucose-medication.test.ts` | Unit conversion; plausible range; bands with and without targets; urgent thresholds; stats; daily averages; CSV escaping; emergency numbers |
| Rules | `tests/rules/firestore.rules.test.ts` ("glucose and medicines") | Owner-only; bad values and contexts are refused |
| Browser | `e2e/care.cjs` (in CI) | Save a reading labelled manual; target puts it "In target"; very-low urgent message with 112 and no dose advice; mmol/L display; CSV and PDF download |
