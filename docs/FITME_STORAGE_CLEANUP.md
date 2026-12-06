# FitMe Storage clean-up (project fit-me1)

Date: 6 December 2026. Tool: `functions/src/scripts/ops-cleanup.ts`, run by `.github/workflows/firebase-ops.yml`.
The tool does a dry run unless asked to apply. Before it deletes a file, it copies the file to the backup bucket and
checks that the copy has the same size and checksum.

## 1. Inventory (before)

| Bucket / path | Files | Size | Last change | Used by | Decision |
|---|---|---|---|---|---|
| `fit-me1.firebasestorage.app/catalog/` | 1 | 1.07 MB | 21 Nov 2026 | Food search index `catalog/foods-index.json.gz` (`functions/src/foods/indexMeta.ts`) | KEEP |
| `…/releases/FitMe-v2.1.0.apk` | 1 | 13.02 MB | 29 Nov 2026 | `app_config/android.apkUrl` points to it (download button, `functions/src/releases/download.ts`) | KEEP |
| `…/releases/FitMe-v2.0.2.apk` | 1 | 12.62 MB | 29 Nov 2026 | Nothing (old version) | UNUSED |
| `…/releases/FitMe-v2.0.1.apk` | 1 | 11.36 MB | 28 Nov 2026 | Nothing (old version) | UNUSED |
| `…/users/{uid}/` | 1 | 0.05 MB | 24 Nov 2026 | A profile photo. Its owner still exists in Auth. | KEEP |
| `fit-me1-backups/pre-v4-20261121-165228/` | 245 | 29.43 MB | 21 Nov 2026 | Firestore export taken before the v4 release | KEEP (the only full database backup) |
| `gcf-sources-…`, `gcf-v2-sources-…` (44 files, 21.6 MB), `gcf-v2-uploads-…` (empty) | | | | Managed by Cloud Functions deploys | Not touched |

Totals for the app bucket: 5 files, 38.11 MB.

There were no files from the old FIT ME AI project, no test uploads, no scan photos (the scanner does not store photos),
no emulator files and no orphaned user files. Nothing is UNKNOWN.

## 2. Paths the code uses (from a search of app, functions, rules, scripts and admin)

| Path | Written by | Read by |
|---|---|---|
| `users/{uid}/profile/avatar-<time>.jpg` | The person (profile photo) | The person |
| `users/{uid}/progressPhotos/…` | The person (progress photos, JPEG) | The person |
| `users/{uid}/foodPhotos/…` | Nobody since 2.10.0 (the scanner sends the photo to the function without storing it) | The person can still read and delete old ones |
| `testimonials/{uid}/…` | The person (testimonial photo) | Staff, then public once approved |
| `public/media/…` | Content editors only (JPEG, PNG, WebP, under 5 MB) | Everyone |
| `public/testimonials/…` | Server only (approved testimonial photos) | Everyone |
| `catalog/…` | Server only (catalogue seed) | Server only |
| `releases/FitMe-v<version>.apk` | Admins only | Everyone (APK download) |

## 3. What was deleted

| What | Count | Size | Result |
|---|---|---|---|
| Old APKs v2.0.1 and v2.0.2 | 2 | 23.98 MB | **BLOCKED**. Google refuses the backup copy: "The billing account for the owning project is disabled in state delinquent". The tool never deletes a file without a checked backup, so both files are still there. |
| Orphaned user files | 0 | 0 | Nothing to do |

Size before: 5 files, 38.11 MB. Size now: 5 files, 38.11 MB.
After billing is fixed: 3 files, 14.13 MB (the two old APKs moved to the backup bucket).

To finish it later: set `.github/ops/request.json` to `{"mode": "cleanup", "apply": true, ...}` on a `feature/...`
branch and push. The tool prints what it backed up and deleted.

## 4. Backup and restore

- APK backups (once billing works): `gs://fit-me1-backups/storage-cleanup-20261206/fit-me1.firebasestorage.app/releases/…`
- Test account backups (done 6 Dec 2026): Firestore `opsBackups/storage-cleanup-20261206/testAccounts/{uid}`. Only the
  server can read these. Each holds a JSON copy of every document the account had.
- Restore a file: copy it back with `gcloud storage cp gs://fit-me1-backups/storage-cleanup-20261206/fit-me1.firebasestorage.app/<path> gs://fit-me1.firebasestorage.app/<path>`
  (Claude does this through the workflow; the owner does not need to.)
- Keep the backups until 5 January 2027 (30 days), then delete them.

## 5. Storage Security Rules (tightened in 2.10.0)

- `users/{uid}/progressPhotos/**` and `users/{uid}/profile/**`: only the owner, JPEG only, with a file-name pattern and a size limit.
- `testimonials/{uid}/**`: the owner uploads; staff can read it for review.
- `releases/**`: anyone can download; only admins can upload APKs.
- `users/{uid}/foodPhotos/**`: no new uploads. The owner can still read and delete old ones.
- `public/media/**`: content editors only, JPEG / PNG / WebP under 5 MB. SVG is no longer allowed (it can carry scripts).
- `catalog/**`: no client access.
- Everything else: denied.
- Tested: 69 rules tests pass in the emulator (Firestore and Storage). Deployed with the 2.10.0 release.

## 6. Live check after the clean-up

Nothing was deleted from Storage, so no image can be broken by it. The live check of 2.10.0 (food images, exercise and
yoga pictures, profile photo) is in `FITME_PROGRESS.md`.
