# FitMe security and privacy audit (product review)

23 December 2026. Covers the changes on `feature/product-review` against 2.13.0. Earlier audits: `FITME_SECURITY_AUDIT.md`, `FITME_SECURITY_AND_DATA_AUDIT.md`. No production rule, setting or record was read or changed.

## Controlled attempts (emulators)

| Attempt | Expected | Result | Evidence |
|---|---|---|---|
| User B reads user A's points balance | Refused | Refused | Rules test |
| User A sets their own balance to 99,999 (database SDK) | Refused | Refused | Rules test |
| The same through a direct HTTP request with A's own sign-in | 403 | 403; balance still 5 | `e2e/engage.cjs` |
| User A creates a ledger entry for 500 points | Refused | Refused | Rules test |
| User A deletes a ledger entry (to claim it again) | Refused | Refused | Rules test |
| Two claims at the same moment | Paid once | Paid once | Integration test |
| A deleted water entry used as evidence | Not counted | Not counted | Integration test |
| The app creates an inbox item of kind "admin" or "support" | Refused | Refused | Rules test |
| The app adds a link field to a reminder record | Refused | Refused | Rules test |
| The app stores a reminder "shown" in the future | Refused | Refused | Rules test |
| User B writes into user A's inbox | Refused | Refused | Rules test |

Rules tests: 86 of 86 on fresh emulators (84 before this work, 2 added).

## What changed in the rules

Two additions, nothing removed or loosened:

1. `users/{uid}/points/{id}`: owner read, all client writes denied.
2. `users/{uid}/inbox/{id}`: owner may create items of kind `local` with a fixed field list; everything else as before.

## Server

| Item | Finding |
|---|---|
| New action `points.claim` in `memberAction` | Requires sign-in, takes no input, limited to 60 calls per user per day, reads only that user's records |
| Secrets | None added. A scan of the change for keys, private keys and passwords found none (only the test password used by the emulator scripts) |
| Logging | No new log line in app or server code |
| Dependencies | None added or removed |
| Known package notices | App: 7 high, 3 moderate. Functions: 8 moderate. All existed before; they come with the Firebase packages |

## Privacy

| Item | Finding |
|---|---|
| Product events (`src/lib/track.ts`) | Fixed names, fixed label values, no health value, no free text; off in emulators; 4 tests |
| "Your data" wording | States what support can see (account, profile, counts) and what it cannot (record contents) |
| Voice | Unchanged: the phone's or browser's speech service; FitMe stores no audio |
| Reminder history | Holds the reminder title and text (for example "Time for water"). Medicine reminders therefore store the medicine name in the person's own inbox; owner-only, exported and deleted with the account |
| Export | Points added to the in-app export; server export already lists everything |
| Deletion | Server delete removes points and inbox. In-app fallback leaves the points documents (see `FITME_DATABASE_CHANGE_REGISTER.md`) |
| Consent for product events | No opt-out exists yet (open decision) |

## Not checked here

- The live project's rules, App Check state and function logs (no access, and not allowed in this task).
- Session expiry and token handling were not changed and not re-tested.
- Penetration testing beyond the attempts above.
