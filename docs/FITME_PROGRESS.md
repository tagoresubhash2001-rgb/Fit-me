# FitMe progress tracker (master prompt Phases 0-10)

Read this first in every session. Prompt: `docs/FITME_MASTER_PROMPT.md`. Rules: `CLAUDE.md` (MASTER RULES at the end).
Status labels: NOT STARTED, DISCOVERED, IN PROGRESS, IMPLEMENTED, BUILD VERIFIED, INTEGRATION VERIFIED,
DEVICE VERIFIED, QA PASSED, QC PASSED, RELEASE READY, BLOCKED.

## Resume point

- Current phase: **Phase 0**, step: release 2.2.0 (PR to `main`, merge, tag `v2.2.0`, deploy, live check).
- Next action after that: Phase 0 quick fixes as 2.2.1 (see roadmap row 0), then Phase 1.
- Branch flow: work on `feature/<phase>` from the latest `main` -> PR into `main` -> merge -> tag -> fast-forward the
  deploy branch `ccr-e653337b-g4rwtg` to `main` (its push runs the Firebase deploy to fit-me1 and, when
  `android/app/build.gradle` changes, the Android release workflow: signed APK, emulator tests API 34 + 29, publish).

## Checklist

| Phase | Theme | Status | Version | Evidence |
|---|---|---|---|---|
| 0 | Audit + guest sign-in + Google hidden | IN PROGRESS | 2.2.0 | see below |
| 0b | Quick fixes from the audit | NOT STARTED | 2.2.1 | |
| 1 | Data model, rules, App Check | NOT STARTED | 2.3.0 | |
| 2 | Timer engine + walking, running, cycling | NOT STARTED | 2.4.0 | |
| 3 | Exercise library | NOT STARTED | 2.5.0 | |
| 4 | Yoga | NOT STARTED | 2.6.0 | |
| 5 | Steps, Health Connect, wearables, health dashboard | NOT STARTED | 2.7.0 | |
| 6 | Diabetes, medication, reminders | NOT STARTED | 2.8.0 | |
| 7 | Nutrition, scanner, meal plans, planning engine | NOT STARTED | 2.9.0 | |
| 8 | Languages, journey, offboarding, responsive | NOT STARTED | 2.10.0 | |
| 9 | Admin RBAC | NOT STARTED | 2.11.0 | |
| 10 | QA/QC, performance, release readiness | NOT STARTED | 3.0.0 | |

## Phase 0 details

| Item | Status | Evidence |
|---|---|---|
| Master rules in `CLAUDE.md`, prompt saved | IMPLEMENTED | commit "Docs: add owner master rules", `docs/FITME_MASTER_PROMPT.md` |
| Audit docs (master audit, inventory, architecture, gap analysis, roadmap, security audit, this tracker) | IMPLEMENTED | `docs/FITME_*.md` |
| Store / order module | DISCOVERED: none exists (Store tab is "Coming soon" + waitlist). No shipping module will be built. | `FITME_FEATURE_INVENTORY.md` section 1 |
| Google sign-in root cause | DISCOVERED (web: auth domain differs from app domain, redirect flow breaks with storage partitioning; Android: unregistered signing keys). Fix needs console steps; not finalized, as asked. | `FITME_AUTH_MIGRATION.md` section 2 |
| Google hidden behind a switch (code kept) | INTEGRATION VERIFIED | `SignInScreen.test.tsx`, `e2e/guest-auth.cjs` |
| Guest entry (Anonymous Auth), persistent | INTEGRATION VERIFIED (emulator) | `e2e/guest-auth.cjs` 6 of 6 |
| Onboarding: welcome, optional email, consent, skippable profile | INTEGRATION VERIFIED (emulator) | same |
| Friendly errors | INTEGRATION VERIFIED | `authErrorKey`, SignInScreen test 3 |
| Rules: guest A cannot read guest B | INTEGRATION VERIFIED | 65 of 65 rules tests |
| Existing logins unaffected | INTEGRATION VERIFIED (email path in `e2e/web-app.cjs`, `features-21.cjs` 9 of 9) | |
| Anonymous Auth on in fit-me1 | pending deploy job | |
| Release 2.2.0 | IN PROGRESS | |

Local checks before the PR (5 Dec 2026): lint clean; app unit tests 219 of 219; rules 65 of 65; functions typecheck;
e2e on the Emulator Suite: guest-auth 6 of 6, features-21 9 of 9.

## Open decisions for the owner (work continues with the default)

1. Guests and the free Welcome Unlock / trial (default: same as today, plus AI limits in Phase 1).
2. Re-enable Google sign-in after the console fixes (default: hidden).
3. Delete inactive guests after 180 days (default: yes, Phase 8, dry run first).

## Blockers (need the owner)

| Blocker | Why | What to do |
|---|---|---|
| Google sign-in on the website | Needs the app's own domain as auth domain and a redirect URI on the Google OAuth client | Google Cloud console steps in `FITME_AUTH_MIGRATION.md` section 2 (can be done together later) |
| Google sign-in from Google Play installs | Play's app signing key fingerprint must be added | Play Console > App integrity, once the app is on Play |
| Cashfree test payment, Phone OTP test number, Token Creator role | Carried over from 2.1 | `docs/TEST-RESULTS-2.1.md` |
