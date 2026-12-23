# FitMe notification centre

23 December 2026. Status: INTEGRATION VERIFIED on the web with emulators. Phone behaviour: IMPLEMENTED, AWAITING HARDWARE VERIFICATION.

## Before

- The bell was hidden whenever there were no messages, so a new user never learned where notifications live.
- Only messages written by the server were listed. A reminder that had rung on the phone left no record: once the
  phone's notification was swiped away it was gone.

## Now

| Part | Behaviour |
|---|---|
| Bell | Always shown for a signed-in person, with a dot when something is unread and a spoken label ("Notifications, 2 new") |
| List | Messages from FitMe and reminders this device really showed, newest first (50) |
| Empty state | Says what will appear here |
| Reading | Opening the list marks everything read in one write. Nothing is deleted by reading |
| Delete | One item at a time, or "Clear all", which asks once more before deleting |
| Settings | A button opens Settings > Reminders |

## What counts as "shown" (no invented history)

A reminder is stored only when the device showed it:

- Web: at the moment the browser shows the notification.
- Phone: when it is still in the notification tray as FitMe opens, when it arrives while FitMe is open, or when it is tapped.

A reminder that was scheduled but never shown is not stored. A reminder swiped away before FitMe is opened again
cannot be seen by the app and is therefore missing from the list. This limit is by design: the alternative would be
listing reminders that may never have appeared.

## Security

- `users/{uid}/inbox/{id}`: the owner may create only `kind: 'local'` items with a fixed set of fields, a time in the
  past and no link. Messages of any other kind (admin, support) are still created only by Cloud Functions, so the
  app cannot forge "a message from FitMe". Rules test: "inbox: the app may keep a reminder it showed, but cannot
  forge a message from FitMe".
- The id is fixed per reminder and minute and updates are refused, so the same reminder is never stored twice.

## Tests

`e2e/engage.cjs`: empty state; message and reminder listed, unread dot, read after opening, still there after a
reload; delete one; clear all needs confirmation and really deletes; Reminder settings opens Settings. 5 of 5.

Not tested: the phone paths (tray, foreground, tap) on a device or emulator.
