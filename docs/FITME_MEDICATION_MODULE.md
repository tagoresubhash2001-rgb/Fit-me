# FitMe medication module and shared reminders (Phase 6, version 2.8.0)

FitMe records the medicines a prescriber chose, exactly as the user types them, and reminds the user at the user's
own times.

- It never changes a dose.
- It never suggests or calculates a dose.
- It never gives treatment instructions.

The dose field is free text, for example "1 tablet". It is shown back unchanged. A disclaimer is at the top of the
screen and on the monthly report.

## Where it is

| Part | Place | Code |
|---|---|---|
| Medicines screen | Health → "Medicines" button → `/medicines` | `src/features/care/MedicinesScreen.tsx` |
| Logic (schedule, states, adherence, refill, form cleaning) | - | `src/domain/medication.ts` (unit tested) |
| Medicines | `users/{uid}/medications/{id}` | owner-only rules; name, dose and frequency shape-checked |
| Dose answers | `users/{uid}/medicationDoses/{medId}-{date}-{HHMM}` | One fixed id per scheduled dose. Answering again updates it and never duplicates it. |
| Reminders | `src/domain/reminders.ts` → `src/data/reminders.ts` | Local notifications on the phone; timers in an open web tab |

## Fields

Each medicine has:

- name
- strength (optional)
- prescribed dose (required, free text)
- frequency: every day / on chosen days / only when needed
- up to 12 times a day
- start date and an optional end date
- before / with / after food, or "not important"
- prescriber's notes
- reminders on or off
- units left and units per dose (optional, for refills)

## Daily use

**Today** lists every scheduled dose in time order. Each dose has a state:

| State | Rule |
|---|---|
| Later today | More than 30 minutes before the dose time |
| Due now | From 30 minutes before the dose time until 2 hours after it |
| Missed | Nothing recorded 2 hours after the dose time, or on any earlier day |
| Taken / Skipped | As the user recorded it |
| Snoozed | For 10 minutes. Then the dose is due again and the reminder rings again. |

- Taken, Skip and Snooze are buttons on each dose.
- "Undo" removes an answer. If the dose was marked taken, Undo also gives back the units it used from the stock.
- Medicines taken "only when needed" have a "Log a dose" button. They are not counted in adherence.

**Adherence** = taken ÷ doses already due × 100.

- It is shown for the last 7 days and for this month.
- Doses that are still upcoming do not count.

**Refills.** When units left and units per dose are given, FitMe shows "about N days left". When 5 days or fewer
are left:

- the line turns red
- a refill reminder rings once a day at 10:00

**Monthly report (PDF).** For each medicine it shows the dose, taken, skipped, missed and adherence. It is shared
or downloaded the same way as the glucose PDF.

## Reminders that can be trusted

- **No duplicates.**
  - Every reminder has a fixed key (`medication:{date}:{medId}-{date}-{HHMM}`) hashed to a fixed notification id.
  - Rescheduling cancels FitMe's pending reminders and schedules the same ids again. The unit test checks that the
    ids are the same.
- **Already answered doses** (taken or skipped) are not reminded.
- **A snooze** schedules one reminder at the snooze end.
- **Medicine reminders ring in quiet hours.** The time was set by the prescriber and user. Other reminders respect
  quiet hours.
- **Survives restart and reboot.**
  - The app reschedules the next 7 days every time it opens or comes back to the foreground.
  - On Android, `@capacitor/local-notifications` restores scheduled notifications after a reboot: its
    `LocalNotificationRestoreReceiver` listens for `BOOT_COMPLETED`.
  - Exact alarms are used only when Android allows them. Otherwise reminders are inexact and may ring a few minutes
    late. This is the honest fallback.
  - **AWAITING HARDWARE VERIFICATION:** a reboot test on a real phone.
- **Permission is asked in context.** The first time a medicine with reminders is saved, FitMe asks for notification
  permission, with its own explanation shown first. It asks only if the user has not answered yet.

## Shared notification system (Phase 6 C)

| Category | Default | Setting |
|---|---|---|
| Water | on | interval, from, to |
| Breakfast, lunch, snack, dinner | on | time each |
| Workout (planned or chosen days) | on | time, days |
| Yoga | **off** | time, days |
| Walk (skipped once the step goal is met) | **off** | time |
| Bedtime | on | minutes before sleep |
| Weekly weigh-in | on | day, time |
| Planner tasks | on | minutes before |
| Medicines | on (each medicine has its own switch too) | each medicine's times |
| Glucose check | **off** | up to 6 times |
| Evening summary (goals) | on | time |

Rules that apply to every category:

- There is one master switch.
- Quiet hours apply, except for medicines.
- Times are local, in the user's IANA time zone. A time-zone change moves every reminder.
- Settings are saved in `users/{uid}/settings/notifications`, so they follow the user to every device.
- On the web, reminders fire while a FitMe tab is open.
- Web push through FCM (`src/data/push.ts`) is set up for server messages. It is not used for these local reminders,
  so a reminder can never arrive twice.

## Tests

| Kind | File | What it checks |
|---|---|---|
| Unit | `src/domain/__tests__/glucose-medication.test.ts` | Schedule by day and weekday; start and end dates; states including snooze expiry; adherence; days left and refill; form cleaning (never invents a dose) |
| Unit | `src/domain/__tests__/reminders.test.ts` | One reminder per dose with stable ids; medicines ring in quiet hours; answered doses skipped; snooze; refill; medicine switch; glucose and yoga off by default |
| Rules | `tests/rules/firestore.rules.test.ts` | Owner-only; dose outcome must be taken, skipped or snoozed |
| Browser | `e2e/care.cjs` | Add a medicine exactly as prescribed; mark the due dose taken; 100 % adherence; monthly PDF; medicine reminder switch is on |
