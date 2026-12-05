# FitMe data model

Version 1, Phase 1 (code 2.3.0), 5 December 2026. Source of truth: `firestore.rules` (who may read and write),
`src/domain/models.ts` (zod schemas shared by the app), `functions/src/**` (server writers). Rules tests:
`tests/rules/firestore.rules.test.ts` (Firestore) and `tests/rules/storage.rules.test.ts` (Storage).

## 1. Rules that apply to every record

| Rule | Where it is enforced |
|---|---|
| Personal data lives only under `users/{uid}/...` and only that user can read or write it (guests included). | `firestore.rules` `isOwner(uid)`; rules tests "guest (anonymous) accounts" |
| Every health record has `id, uid, createdAt, updatedAt, date (YYYY-MM-DD, user's local day), tz (IANA), source, status`. | `validRecord()` |
| `source` is one of `manual`, `ai`, `device`, `import`; `status` one of `active, deleted, planned, completed, skipped`. | `validRecord()` |
| `uid` and `createdAt` never change after creation. | `immutableOnUpdate()` |
| Deletes from the app are soft (`status: deleted`) so they can be undone; account deletion removes everything. | `src/data/records.ts`, `functions/src/account/deleteAccount.ts` |
| A client can never set `role(s)`, `plan`, `entitlement`, `isAdmin`, `deletedAt`, or `emailVerified: true`. | `noServerFields()`, `validContact()` |
| Unknown collections are denied. | final `match /{document=**}` |

## 2. Where a value comes from (provenance)

Owner master rule 5: every health value is labelled. The label is derived from `source` (and `measured` for
direct sensor samples) by `provenanceOf()` in `src/domain/provenance.ts` and shown with `ProvenanceTag`.

| `source` | Label shown | Examples |
|---|---|---|
| `manual` (or `import`) | Manual entry | weight typed in, water tap, manual sleep |
| `device` | Device-derived (+ device / app name) | steps and sleep from Health Connect / HealthKit, daily heart-rate summary |
| `device` + `measured: true` | Measured (+ device name) | a single sensor sample with its time (Phase 5) |
| `ai` | Estimated | AI food photo scan, AI food text |
| calculated in the app | Estimated (+ how) | calories burned from MET x time x weight; general targets |

FitMe never invents a measurement. Missing data is shown as missing ("—" or an empty state), never filled in.

## 3. User data (`users/{uid}`, owner-only)

| Path | What | Written by |
|---|---|---|
| `users/{uid}` | Profile: name (optional), birthYear, sex, heightCm, weightKg (all optional for guests), goal, targets + `targetsSource` (`general` or `personal`), country, currency, language, units, timezone, optional `contactEmail` with `emailVerified: false`, photo | app |
| `users/{uid}/foodLogs, waterLogs, workoutLogs, weightLogs, sleepLogs, stepLogs` | Daily logs | app (manual / ai via confirmed result), device sync |
| `users/{uid}/healthDaily` | One record per day per platform: steps, heart rate summary, resting HR... | device sync |
| `users/{uid}/plans, schedule, habits, reports, savedMeals, recipes, customFoods, progressPhotos` | Planner, habits, PDF reports, saved meals, photos (file in Storage `users/{uid}/progressPhotos/`) | app |
| `users/{uid}/settings/{consents, notifications, devices, privacy}` | Consent (version + time), reminder settings, connected devices, photo privacy | app |
| `users/{uid}/aiThreads/{id}/messages` | AI coach conversation | server only (user reads, deletes) |
| `users/{uid}/inbox/{id}` | Messages from staff, support replies, reminders | server only (user reads, marks read, deletes) |

## 4. Server-only data (clients cannot write; most cannot read)

| Path | What | Client access |
|---|---|---|
| `entitlements/{uid}` | Plan, expiry, source (store / web / grant) | owner reads |
| `access/{uid}` | Welcome Unlock and trial dates | owner reads |
| `accountCountry/{uid}` | **New (Phase 1, audit S2).** Country used for plan rules and stage lengths. Copied once from the profile; staff can change it (Admin action `users.country`, logged). | none |
| `grants/{uid}` | Staff-granted plan | owner reads |
| `billing/{uid}/**`, `payments`, `coupons`, `trialRegistry` | Billing state, payments, coupons, one-trial-per-identity registry (hashed) | none |
| `usage/{key}` | Daily counters for limits (per user, and per hashed network address for guest AI use) | none |
| `metrics/appCheck_{day}` | **New (Phase 1).** App Check monitor counts per platform (verified / missing). Counts only. | none |
| `userStatus/{uid}` | Deactivated by staff | owner reads |
| `adminLogs`, `staff`, `appConfigVersions` | Admin audit log, staff list, config history | staff reads (by role) |

## 5. Shared catalogue and configuration (read by signed-in users, written by the server or staff)

`foods`, `foodMicros` (Premium only), `exercises`, `appConfig/*` (features, pricing, policy, limits),
`pages`, `announcements`, `publicTestimonials`, `app_config` (release info, readable by anyone).

## 6. Public forms (create-only, anyone)

`contact_messages` (website contact form and in-app support), `deletion_requests` (website account-deletion form),
`ios_waitlist`, `app_downloads`. Rules check the shape and size of each document; nobody but staff can read them.
Risk S5 (spam): limited today by shape checks; App Check (monitor now, enforce later) is the planned control.
Staff see contact messages and deletion requests in Admin > Support (2.2.1).

## 7. Retention and deletion

| Data | Kept | Deleted by |
|---|---|---|
| All `users/{uid}/**`, Storage files, entitlements, access-related docs, `accountCountry`, usage counters | while the account exists | Settings > Delete account (`deleteAccount` function); D1 gaps (grants, testimonials, support messages, AI usage...) fixed in Phase 8 |
| Guest accounts | while used | inactive-guest clean-up after 180 days (Phase 8, dry run first) |
| `metrics/appCheck_*` | 90 days (counts only, no personal data) | Phase 8 clean-up job |
| Device offline cache | until sign-out | sign-out deletes it on the device (2.2.1) |

## 8. Limits and abuse protection

| Control | Value | Code |
|---|---|---|
| AI per account per day | per plan, editable in Admin > Limits | `dailyLimit()`, `consume()` |
| AI for guests, per network address per day (shared by all guests on that address) | 300 | `consumeGuestAi()` in `functions/src/lib/rateLimit.ts` |
| Barcode lookups per account per day | 200 | `functions/src/foods/barcode.ts` |
| Contact / diagnostics / coupons / web link | 5 / 10 / 30 / 20 per day | `functions/src/member/member.ts`, `account/webLink.ts` |
| Function instances | max 2 per function (raise for launch traffic, audit P1) | `functions/src/lib/callable.ts` |
