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
