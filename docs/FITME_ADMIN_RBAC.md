# FitMe admin panel and roles (Phase 9, version 2.11.0)

There is **one** admin panel: `/admin` in the same app (`src/features/admin/`). It talks to the server through one
Cloud Function, `adminAction` (`functions/src/admin/control.ts`, `functions/src/admin/care.ts`), plus a few older
`admin*` functions.

## How roles work

- A role is a Firebase Auth **custom claim** (`role`).
- Only a **Super Admin** can give or remove a role, through `adminSetRole` (Admin management page). There is no
  client-side admin flag anywhere.
- The role to section matrix is in `src/domain/adminRoles.ts`. The server uses an exact copy
  (`functions/src/lib/adminRoles.ts`, checked by a test).
- Every server action names its section. The server refuses the action if the caller's role cannot open that
  section (`requireSection`).
- Security Rules repeat the checks for the few collections staff read directly. All user health data stays
  owner-only in the rules, for every staff role.
- Every change made by staff is written to the immutable `adminLogs`.

## Roles and what they can open

| Role | Sections | Health data |
|---|---|---|
| Super Admin | Everything except "My clients": overview, users, finance, plans, trials, coupons, content (exercises, yoga, pages, strings, media), foods, testimonials, notifications, features (including the Google Sign-In switch), settings, API keys, support, releases, admin management, activity log (plus the care access log) | None |
| Admin | Same as Super Admin, except admin management and API keys | None |
| Finance | Overview, finance, plans, trials, coupons, activity log | None |
| Content editor | Overview, content, foods, testimonials, notifications | None |
| Support (and the older name Moderator) | Overview, users, testimonials, support, foods | None |
| **Nutritionist** (new) | My clients only | Only for clients **assigned** to them **who said yes**. Only: food diary, water, weight, blood sugar, meal plans. |
| **Fitness coach** (new) | My clients only | Only for clients **assigned** to them **who said yes**. Only: workouts, steps, sleep, weight, fitness plans, yoga routines. |

Nobody on the staff ever sees medicines, progress photos, messages, coach chats or contact details through the panel.

## Care team: nutritionists and fitness coaches

1. **Assign.** A Super Admin or Admin opens a user (User management) and picks a nutritionist and/or fitness coach
   under **Care team**. Saved by the server in `careAssignments/{uid}` and logged in `adminLogs`. The user gets an
   inbox message.
2. **Consent.** The user opens **Settings → Care team** and switches sharing on, per role
   (`users/{uid}/settings/careConsent`). Only the user can write this (Security Rules). They can switch it off at
   any time, and access stops at once.
3. **View.** The nutritionist or coach opens **My clients**:
   - Before consent, a client shows only as "#1234, waiting for their consent". No name, no data.
   - After consent, they see the name, age (not the birth date), basic profile, and the last 30 days of the record
     types of their role.
4. **Audit.** Every view writes a line to `careAccessLogs` (who, which client, which record types, when). Super
   Admins and Admins read it in **Activity log → Care team access log**.
5. **Notes.** Consultation notes, follow-ups with a date (mark as done), coaching notes and session notes, in
   `careNotes`. Only staff of the same role see them, and only while they are assigned and have consent. They are
   included in the user's server data export and deleted with the account.

Server code: `functions/src/admin/care.ts`. Shared rules: `src/domain/careTeam.ts` (copy in functions).

### What each care feature covers from the master prompt

| Asked for | Status |
|---|---|
| Nutritionist: dashboard, assigned users | INTEGRATION VERIFIED ("My clients") |
| Nutritionist: meal plans, food diary, nutrition reports | INTEGRATION VERIFIED (read-only view of the user's meal plans, food diary, water, weight, blood sugar) |
| Nutritionist: food recommendations, consultation notes, follow-ups | INTEGRATION VERIFIED as notes and dated follow-ups. Writing plans into the user's account is NOT STARTED on purpose: the user stays the only writer of their own data. |
| Coach: assigned users, workouts, progress, session history, coaching notes | INTEGRATION VERIFIED (same pattern) |
| Coach: exercise library | Already in the app for everyone; editing is the Content role |
| Explicit consent + assignment, every access logged | INTEGRATION VERIFIED |

## Support

Tickets come from the in-app contact form and the website form. Support staff can:

- list tickets by status (open, answered, closed)
- reply (the reply reaches the user's inbox)
- close tickets
- see the user's diagnostics and connected devices
- handle deletion requests

**Not built yet:** escalation to another staff member and a separate issue tracker. Status: NOT STARTED.
Today a ticket can be left open for an admin, who sees the same list.

## Operations and shipping

Phase 0 found **no real store or order module**. The Store tab shows "Coming soon", with a waitlist only. So no
orders, shipping, couriers or returns were built.

A future module would need:

- orders and payments through Cashfree split payments (never in-app purchase)
- inventory and shipments, courier and tracking numbers, dispatch and delivery status
- returns and refunds
- customer notifications
- an "operations" role that sees orders, but never health data

Status: NOT STARTED (not needed until the Store opens).

## Tests

| Test | What it proves |
|---|---|
| `tests/rules/firestore.rules.test.ts` → "care team" | For all 8 roles: no direct reads of a user's profile, food, workouts, blood sugar, consent, assignment, notes or access log, and no writes. The user can write only their own consent, in the right shape. The user can read their assignment but not change it. Other users are denied. |
| `src/domain/__tests__/careTeam.test.ts` | Assignment AND consent are both needed. Consent for one role does not open the other. Least privilege scopes. Care roles open only "My clients"; business roles never open it. |
| `functions/test/care.test.ts` | Every care action sits in the right section: client data in "clients" (care roles only), assignment in "users" (admins), access log in "logs". |
| `e2e/care-team.cjs` (emulators, separate accounts) | The full flow, 9 steps: menu limits, assign, waiting without name, consent on, view (food yes, workouts no) and log entry, notes and follow-up, access log for the super admin, consent off refuses again, an unassigned coach sees nobody. |

## Live status

All care team actions run in Cloud Functions. While billing on fit-me1 is off they cannot run live, so the live
panel shows an error for them. **BLOCKED (billing)** for live use. The Security Rules (consent, assignment, deny all
staff) are deployed with 2.11.0.
