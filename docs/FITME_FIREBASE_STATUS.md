# FitMe Firebase status (project fit-me1)

Checked on 6 December 2026 with the deploy service account, through the GitHub workflow
`.github/workflows/firebase-ops.yml` (`firebase-ops`). This session has no Firebase or gcloud login of its own, so
every check runs in that workflow. The repository is public, so the workflow prints only totals and masked emails.

To run the check again: change `requestedAt` in `.github/ops/request.json` on a `feature/...` branch and push.
`"mode": "audit"` only reads. `"mode": "cleanup"` is a dry run unless `"apply": true`.

## Summary

| Area | Result | Status |
|---|---|---|
| Who can manage fit-me1 | One Google account is **Owner** (s***@gmail.com, masked). The deploy service account has Firebase Admin, Storage Admin, Datastore Owner, Cloud Functions Admin, Cloud Run Admin, Secret Manager Admin and the build roles. | OK. No account needs to be added. |
| Billing | A billing account is linked (Blaze), but Google reports it as **"disabled in state delinquent"**: the payment has failed or the account was closed. | **BLOCKED** (owner must fix the payment) |
| Firebase Auth | Anonymous (guest): on. Email: on. Phone: on. Google: on in Firebase, hidden in the app (`AUTH_GOOGLE_ENABLED=false`, code kept). Apple: on. | OK |
| Firestore | Running. Rules and indexes deploy. 30 indexes, the same as `firestore.indexes.json`. | OK |
| Storage | Bucket `fit-me1.firebasestorage.app` (5 files, 38.11 MB). Reading works. Copying, writing and changing files fail because of billing. | Partly BLOCKED (billing) |
| Cloud Functions | 45 functions are deployed, from the last deploy before billing stopped. They do not answer while billing is off. New deploys fail. `guestCleanup` (new in 2.10.0) is not deployed. | **BLOCKED** (billing) |
| Hosting | Site `fit-me1`, live channel only. Keeps the last 5 releases for rollback. | OK |
| App Check | The App Check API is not turned on for fit-me1, so nothing is enforced. The app runs without App Check tokens. | NOT STARTED (needs billing first for reCAPTCHA Enterprise) |
| Secret Manager | Google answers "BILLING_DISABLED". The AI key and payment secrets cannot be read or set. | **BLOCKED** (billing) |
| Cloud Scheduler, Pub/Sub, Eventarc, Cloud Build, Artifact Registry, Cloud Run | Turned on (needed by functions) | OK, but unusable until billing works |

## What the owner must do

**Fix the billing account (one step, in a browser).**

1. Open https://console.cloud.google.com/billing/linkedaccount?project=fit-me1 while signed in with the Owner account.
2. It shows the billing account linked to fit-me1. Open it and fix the payment method (add a working card or pay the
   amount due). If that account is closed, choose **Change billing account** and pick a working one.
3. Tell Claude when done. The next deploy then sends the Cloud Functions, and Claude sets the secrets and tests the
   food scan, barcode lookup, server export, server delete and the guest clean-up job.

Nothing else needs the owner: the Owner and service account roles are already correct.

## Details

### Enabled Google services (relevant ones)

artifactregistry, cloudbilling, cloudbuild, cloudfunctions, cloudscheduler, eventarc, firebase, firebaseappdistribution,
firebaseapphosting, firebaseextensions, firebasehosting, firebaseinstallations, firebaseremoteconfig, firebaserules,
firebasestorage, firestore, identitytoolkit, pubsub, run, secretmanager, storage. Not on: firebaseappcheck.

### Storage buckets

| Bucket | Content | Notes |
|---|---|---|
| `fit-me1.firebasestorage.app` | catalog/ (food search index), releases/ (3 APKs), users/ (1 profile photo) | The app's bucket. See `FITME_STORAGE_CLEANUP.md`. |
| `fit-me1-backups` | Firestore export from 21 Nov 2026 (before v4), 245 files, 29.43 MB | Kept: the only full backup of the database. |
| `gcf-sources-…`, `gcf-v2-sources-…`, `gcf-v2-uploads-…` | Function source uploads | Managed by Google Cloud Functions. Not touched. |

### Cloud Functions

45 deployed (44 second generation plus `onUserCreated` first generation). All of them are still in the code, so
nothing was deleted. In the code but not deployed: `guestCleanup` (needs billing).

### Hosting

- Before: the live channel plus 10 preview channels (pr-5 to pr-13 and `staging`), and 49 stored releases.
- Done on 6 Dec 2026: the 10 preview channels were deleted. The live channel now keeps 5 releases for rollback.
- Headers (`firebase.json`): hashed files under `/assets/` are cached for a year. `index.html`, `offline.html`,
  `sw.js` and the manifest are `no-cache, no-store`. Everything else is `no-cache`. So people get a new version on
  their next visit.
- Rewrites: `/app/**`, `/admin/**` and `/vendor/**` go to the app shell. `/p/**` goes to the website.

### Firestore indexes

30 deployed and 30 in `firestore.indexes.json`. They are the same; Firebase only adds the document id at the end of
each deployed index. Nothing to remove.

### Firestore collections

access, adminLogs, aiUsage, appConfig, appConfigVersions, app_config, app_downloads, exercises, foodMicros, foods,
notifications, staff, trialRegistry, users and their sub-collections. All are used by the current code. No test or
emulator collections were found, so no data was deleted.

`opsBackups` (new, 6 Dec 2026) holds the backups of the deleted test accounts. Only the server can read it (the
Security Rules deny everything not listed). It can be deleted after 5 January 2027.

### Auth accounts

- Before: 32 accounts, of which 8 were made by automated tests (`…@example.com`, a test-only domain).
- The 8 test accounts were made by the Android release test robot (`qa-android-<run>@example.com`).
- Done on 6 Dec 2026: their data was backed up (to `opsBackups`), then the accounts and their data were deleted.
- After: 24 accounts (10 guests, 14 with email). No real account was touched.

### Food catalogue refresh (diet and allergen tags)

The tags are built by `functions/src/foods/planTags.ts` during the catalogue seed. The seed writes about 16,000
documents and rebuilds `catalog/foods-index.json.gz` in Storage, which needs Storage writes.

Status: **BLOCKED** (billing). Storage writes fail, and a half-done seed would leave the search index out of step with
the foods. It runs on the first deploy after billing is fixed.
