# FitMe Points and rewards

23 December 2026. Branch `feature/product-review`. Status: INTEGRATION VERIFIED on the Firebase emulators (web). Not released.

## What it is

Points are a thank-you for healthy routines. They have no money value, they cannot be bought, nothing in FitMe is
locked behind them, and they are never taken away.

| Routine | Points | How often |
|---|---|---|
| Log a meal | 5 | Once a day, for the first food of the day |
| Reach the water goal | 5 | Once a day |
| Reach the step goal | 5 | Once a day; more steps never earn more |
| Log sleep (typed in or from a watch) | 3 | Once a day |
| Do a workout or walk | 5 | Once a day |
| A steady week | 20 | Once a calendar week, when FitMe was used on 5 of the last 7 days |

No rule rewards eating less, losing weight or exercising beyond the goal. A unit test fails if such a rule is added
(`functions/test/points.test.ts`).

## How it is kept safe (the ledger)

| Risk | Protection | Evidence |
|---|---|---|
| A user writes points for themselves | `users/{uid}/points` is read-only for the owner; every write is denied by Security Rules | Rules test "points: the owner reads the ledger and balance; no app can write a point"; e2e `engage.cjs` sends the write with the user's own sign-in and gets HTTP 403 |
| The same award is paid twice | Each award has a fixed id (rule + day, or rule + week) and is created inside one database transaction with the balance | Integration test: two claims sent at the same moment pay the water goal exactly once |
| The app decides what was earned | It does not. `memberAction` `points.claim` takes no input; the server reads the person's own records | `functions/src/member/points.ts` |
| Deleted entries are counted | Records with status `deleted` are ignored | Integration test (a deleted 4,000 ml entry does not pay) |
| Request flooding | 60 claims per user per day (`consume`) | `functions/src/member/member.ts` |
| Another user reads the points | Owner-only read | Rules test |

**Known limit, stated on purpose:** the evidence is the person's own diary, which they can fill in themselves. Points
therefore measure routine, not proof. That is acceptable while points have no value. Before any reward can be
exchanged for points, the reward system must add its own checks (for example, device-verified steps only).

## Data

- `users/{uid}/points/{rule}-{date}`: `{ kind: 'earn', rule, points, date, createdAt }`
- `users/{uid}/points/_balance`: `{ kind: 'balance', balance, lifetime, updatedAt }`
- Included in the data export (server and in-app). Deleted with the account by the server (`recursiveDelete`).
  The in-app fallback delete cannot remove them (the rules forbid client deletes); see `FITME_DATABASE_CHANGE_REGISTER.md`.

## In the app

- Home tile "FitMe Points" with the balance and today's points.
- Sheet: balance, what earns points with a tick for what is done today, history from the ledger, and a fairness note.
- The app asks the server to check after a diary entry is saved and when FitMe opens (one request, delayed and
  silent on failure; logging never waits for it).
- One friendly message when points arrive. No sound, no streak-loss warning, no countdown.

## Future rewards (architecture only, nothing built)

- Redemption must be a server action that writes a `kind: 'spend'` ledger entry in the same transaction as the
  balance, with its own fixed id per redemption. The balance document already separates `balance` from `lifetime`.
- It must stay separate from payments: no payment provider, price or subscription is involved in points.
- Reward rules need the owner's decision (what, for whom, with which proof). Status: NOT STARTED.

## Tests

| Test | Result |
|---|---|
| `functions/test/points.test.ts` (rules of the game) | 7 of 7 |
| `tests/integration/callables.test.ts` points case (emulator) | pass |
| `tests/rules/firestore.rules.test.ts` points case | pass |
| `e2e/engage.cjs` points steps (Chrome, emulators) | 3 of 3 |
| `src/data/__tests__/points.test.ts` (app shows the server's values) | 1 of 1 |

Not tested: a real phone; the live server (not deployed).
