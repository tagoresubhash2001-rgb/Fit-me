# FitMe water tracking

23 December 2026. Audit only: the dedicated water screen already existed (Health > Water) and no fault was found.

| Requirement | Found | Where |
|---|---|---|
| Dedicated screen | Yes | `/health/water`, `src/features/health/WaterPanel.tsx` |
| Progress against a goal | Ring with total and goal | same |
| One-tap amounts | − / + one glass, and preset sizes | same |
| Own amount, in ml or fl oz | Yes | `VolumeInput` |
| Own daily goal, with a suggested value from body weight (35 ml per kg) | Yes, 500 to 8,000 ml | Edit target sheet |
| Today's entries, edit and delete | Yes, each with undo | same |
| History | Chart with the goal line and time ranges | same |
| Home shortcut | Water tile with "Add 250 ml" | `HomeScreen.tsx` |
| Reminders | Water reminder with "Add" on the notification | `src/data/reminders.ts` |
| Stored as | `users/{uid}/waterLogs` (`ml` 1 to 5,000), soft delete | `src/domain/models.ts` |

## What changed in this work

- Reaching the water goal now earns FitMe Points once a day (`FITME_POINTS_AND_REWARDS.md`).
- 29 water texts that were English in Kannada and Malayalam, and 6 in Telugu, Tamil and Hindi, are translated.

## Checks

- `e2e/engage.cjs`: water added from Home until the goal; the database total, the Home tile and the points agree.
- `e2e/sync.cjs` (earlier): water logged on one device appears on another.

## Open

- Drinks other than water are not distinguished. Not requested; left as is.
- An entry cannot be given a past time of day from the Home tile (it can be edited on the water screen).
