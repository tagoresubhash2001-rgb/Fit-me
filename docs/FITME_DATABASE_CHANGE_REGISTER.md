# FitMe database change register

23 December 2026. Branch `feature/product-review`. No production data was read or changed. All changes were tested on the emulators only.

| # | Change | Why | Existing schema | New | Compatibility | Rules | Rollback | Tests |
|---|---|---|---|---|---|---|---|---|
| 1 | `users/{uid}/points` (ledger and `_balance`) | FitMe Points need a ledger the app cannot write | None | See `FITME_POINTS_AND_REWARDS.md` | Older apps ignore it | Owner read; all client writes denied | Remove the rule block and the function action; documents can stay | rules, integration, e2e |
| 2 | `users/{uid}/inbox`: owner may create `kind: 'local'` | Keep reminders the device showed | Server-created items only | Same collection, one more kind with `category`, `shownAt` | Older apps list them as messages | Create limited to fixed fields; other kinds still server-only | Remove the create rule | rules, e2e |
| 3 | No new top-level collection | A separate "notifications" collection was rejected as a duplicate of the inbox | | | | | | |
| 4 | No profile field added | Completeness is computed from existing fields | | | | | | |

## Indexes

None needed: both points queries order by one field of one collection (automatic single-field index).

## Account deletion and export

| Path | Points | Local reminders |
|---|---|---|
| Server export (`exportData`) | Included (lists all subcollections) | Included |
| In-app export | Included (added) | Included (inbox was already exported) |
| Server delete (`deleteAccount`) | Deleted (`recursiveDelete` of `users/{uid}`) | Deleted |
| In-app fallback delete (only when the server cannot be reached) | **Not deleted**: the rules forbid client deletes so that a ledger entry cannot be removed and claimed again. What stays is rule name, points and date, no health values | Deleted |

Open item (P3): after an in-app fallback delete, the leftover points documents have no owner. They should be removed by the existing guest clean-up job or a small server job. NOT STARTED.

## Deploy order when released

Security Rules and Cloud Functions before the website, so that the Points tile and the reminder history find their rules.
