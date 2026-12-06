# FitMe security audit

Version 1, Phase 0 (5 December 2026, code 2.2.0). Updated in Phase 1 (data model, rules, App Check) and Phase 10
(final check). Details and evidence for each finding: `FITME_MASTER_AUDIT.md` section 4.

## Summary in simple words

- Your users' health data is private: every user, including guests, can read and change only their own records.
  This is enforced by the database rules, and 65 automatic rule tests check it (4 new tests for guests).
- No secret keys are in the app or in GitHub. AI (Gemini), payment (Cashfree) and other keys stay on the server.
- The main gaps: the "App Check" shield is not switched on yet, a few free benefits can be repeated by making new
  accounts, and deleting an account leaves some records behind. These are planned in Phases 1 and 8.

## 1. Firestore and Storage rules

| Area | Finding | Status |
|---|---|---|
| Private data | All personal data is under `users/{uid}/...`; read/write only when `request.auth.uid == uid`. Unknown subcollections are denied. | INTEGRATION VERIFIED (rules tests) |
| Guests (anonymous) | Same rules as other users; guest A cannot read, list, write or delete guest B or a registered user (and the reverse). | INTEGRATION VERIFIED (Phase 0 tests) |
| Profile fields the client may not set | `role`, `roles`, `plan`, `entitlement`, `isAdmin`, `deletedAt`; new in Phase 0: `emailVerified` can only be `false`, `contactEmail` must look like an email. | INTEGRATION VERIFIED |
| Server-only data | `entitlements`, `access`, `grants`, `billing`, `payments`, `trialRegistry`, `foods`, `exercises`, `appConfig` writes: no client writes. | INTEGRATION VERIFIED |
| Staff | Staff roles come only from Auth custom claims set by Cloud Functions (`staffRole()`, `roleIn()`); a made-up claim gives nothing (test). | INTEGRATION VERIFIED |
| Public create-only collections | `contact_messages`, `deletion_requests`, `ios_waitlist`: anyone can create a well-formed document; nobody else reads them except staff. Spam protection is only App Check (off) and shape checks. | Risk S5 (Phase 1) |
| Storage | Owner-only under `users/{uid}/`; 10 rules tests. | INTEGRATION VERIFIED |

## 2. Keys and secrets

| Check | Result |
|---|---|
| Secret keys in frontend code or git | None found. Gemini, Cashfree, RevenueCat and the Android upload key are in Secret Manager (`functions/src/billing/secrets.ts`, `functions/src/admin/secrets.ts`, release workflow). |
| Public client config | `deploy/web-config.dev.json` and `android/app/google-services.json` hold the public Firebase config. This is not a secret by design; access is controlled by rules and, later, App Check. |
| Deploy identity | GitHub Actions uses keyless Workload Identity Federation; no service-account key in GitHub (fallback secret only if set). |

## 3. Authentication

| Item | Status |
|---|---|
| Guest entry (Anonymous Auth), persistent | INTEGRATION VERIFIED (web emulator); Android emulator check in the release workflow |
| Google sign-in | Hidden (switch off). Root cause: `FITME_AUTH_MIGRATION.md` section 2 |
| Raw Firebase errors | Never shown: all go through `authErrorKey()` to translated sentences; technical details are logged without personal data |
| Passwords | Not required for new users. Existing email/password accounts still work |
| Guest sign-out | Warns first, because the guest profile cannot be opened again |
| Free stages per guest | Risk S3: each new guest gets the Welcome Unlock and trial. Phase 1: AI rate limits per device/IP + owner decision |

## 4. Open risks (from `FITME_MASTER_AUDIT.md`)

| ID | Risk | Severity | Planned |
|---|---|---|---|
| S1 | App Check not enforced (web key missing, native plugin not started, callables not enforcing) | high | 2.3.0: monitor mode (native plugin started, every call counted per platform in `metrics/appCheck_{day}`, deploy job registers reCAPTCHA Enterprise + Play Integrity and reports). Enforce when counts show current versions verified (see App Check plan) |
| S2 | Plan rules use the profile country, which the user can edit | medium | Fixed in 2.3.0: server-only `accountCountry/{uid}`, staff change logged |
| S3 | Free stages repeatable with new unverified/guest accounts | medium | 2.3.0: guests share an AI pool per network address (300/day, hashed). Welcome Unlock for guests: owner decision 1 |
| S4 | Planner and reports gated only in the app | medium | Phase 7 (planning engine moves plan generation to the server; the data itself is the user's own) |
| S5 | Public create-only collections can be spammed | medium | Phase 1 (App Check + function) |
| S6 | `android:allowBackup="true"` | low | Fixed in 2.2.1 |
| S7 | Sign-out keeps the offline cache on the device | low | Fixed in 2.2.1 |
| S8 | `app_config` release writes not in the admin log | low | Phase 9 |
| S9 | `lookupBarcode` has no daily limit | low | Fixed in 2.2.1 (200/day) |
| D1 | Delete account leaves some records (access, grants, testimonials, support messages, AI usage...) | high | Phase 8 |
| M2 | Website deletion requests are stored but not processed (Google Play requirement) | high | Phase 0 quick fixes (admin list) and Phase 8 (processing) |

## 5. App Check plan (S1)

1. Monitor (2.3.0, now): tokens are sent where a provider is set up; nothing is rejected. Each callable counts
   verified / missing per platform per day (`metrics/appCheck_{day}`); the deploy job prints the last 3 days.
2. Register providers: web reCAPTCHA Enterprise key and Android Play Integrity (deploy job `appcheck-setup`, needs
   billing on). The web site key is then added to the build (`VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`).
3. Note: Play Integrity verifies only installs from Google Play. APKs downloaded from the website will show as
   "missing", so Functions enforcement for Android waits until the app is on Google Play (or uses a custom provider).
4. Enforce, one service at a time, when at least 98% of calls from current app versions are verified for 7 days:
   Cloud Functions (`ENFORCE_APP_CHECK = true`), then Firestore, then Storage. Roll back by switching it off again.

## 6. Final check (Phase 10, 6 December 2026, version 2.11.x)

### Summary in simple words

- Health data is still private to each person. Staff, including the new nutritionist and coach roles, cannot read
  it directly. They only see it through the server, after the person agrees, and every look is written down.
- No secret keys in the app or in GitHub (checked again).
- Deleting an account now removes the person's records everywhere on the server, not only their own folder.
- Still open: App Check is in "count only" mode, and server protections cannot run live until billing is fixed.

### Results

| Area | Check | Status |
|---|---|---|
| Rules | Firestore and Storage rules, 82 emulator tests, including all 8 staff roles against health data, consent and care records | INTEGRATION VERIFIED (CI `emulator-tests`) |
| Auth boundaries | Guests, users and staff isolated; roles only from custom claims set by a Super Admin through the server | INTEGRATION VERIFIED (rules tests, `care-team.cjs`, `admin-v4.cjs`) |
| Roles | Each role opens only its sections; the server checks the section for every action (`requireSection`); app and server use the same role table (mirror test) | INTEGRATION VERIFIED |
| Consent | Care staff need assignment AND the person's consent; switching consent off stops access at once | INTEGRATION VERIFIED (`care-team.cjs` 9/9 in Chrome, Firefox, Safari engines) |
| Logs | Staff changes in `adminLogs` (no client writes); every care view in `careAccessLogs` (who, whom, which record types, when; no health values) | INTEGRATION VERIFIED |
| Secrets | Pattern scan of every tracked file and the built web app (Google API keys, private keys, service-account JSON, Stripe / RevenueCat / Cashfree / GitHub tokens). Only hits: the public Firebase web and Android config (not secret by design) and the header *names* in the Cashfree code (values come from Secret Manager) | QA PASSED (6 Dec 2026) |
| Rate limits | AI: daily limits per plan (`limitDefaults.ts`, overridable in `appConfig/limits`); guests share a per-network AI pool; barcode 200 a day | IMPLEMENTED; live BLOCKED (functions need billing) |
| App Check | Monitor mode: calls are counted, nothing is refused (`ENFORCE_APP_CHECK = false`). Provider registration (reCAPTCHA Enterprise, Play Integrity) BLOCKED by billing | BLOCKED (billing), then owner decision to enforce |
| Export | Server export and in-app export (works without functions) include profile, all records, settings, care team and notes | INTEGRATION VERIFIED; live in-app export QC PASSED (2.10.1) |
| Deletion (D1) | Phase 10 closes the gap. The server now also deletes access, grants, deactivation flag, wearable links, care assignment, care notes, testimonials (taken off the website first), support messages, diagnostics, AI usage and usage counters, plus files under `users/{uid}/` and `testimonials/{uid}/`. Kept on purpose, with no health data: payment records (law), the trial hash (stops repeat free trials), admin and care access logs (audit). A test fails if a new per-user server record is added without a decision | IMPLEMENTED; unit tested (`functions/test/deletion.test.ts`); live BLOCKED (functions need billing). The in-app delete without functions removes all of the person's own data |
| Website deletion requests (M2) | Listed for staff with status changes logged | IMPLEMENTED; processing uses the same server delete (BLOCKED live) |

### Open risks after Phase 10

| ID | Risk | Status |
|---|---|---|
| S1 | App Check not enforced | BLOCKED (billing to register providers; then 7 days of counts before enforcing) |
| S3 | Free stages repeatable with new guest accounts | Reduced (trial hash, shared guest AI pool); owner decision 1 still open |
| S5 | Public create-only forms can be spammed | Shape checks only until App Check is on |
| B1 | No server-side protection runs live while Cloud Functions cannot deploy | BLOCKED (billing) |
