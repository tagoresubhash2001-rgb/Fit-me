#!/usr/bin/env node
/**
 * Publishes a signed APK: uploads it to Storage releases/FitMe-v<version>.apk and merges the release fields into
 * Firestore app_config/android (version, code, size, date, apkUrl, notes, minSupportedVersionCode). Other fields in
 * the document are kept. Used by .github/workflows/android-release.yml with the deploy identity.
 *
 *   node scripts/publish-android-release.mjs <apk> --version 2.0.2 --code 202 --min 202 --notes "..." [--project fit-me1] [--notify]
 */
import { createRequire } from 'node:module';
import { statSync } from 'node:fs';
import { join } from 'node:path';

const req = createRequire(join(process.cwd(), 'functions', 'package.json'));
const { initializeApp, applicationDefault } = req('firebase-admin/app');
const { getFirestore, FieldValue } = req('firebase-admin/firestore');
const { getStorage } = req('firebase-admin/storage');

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const apk = process.argv[2];
const version = arg('version');
const code = Number(arg('code'));
const min = Number(arg('min', String(code)));
const project = arg('project', 'fit-me1');
if (!apk || !version || !code) throw new Error('usage: publish-android-release.mjs <apk> --version X --code N [--min N] [--notes "..."]');
if (project !== 'fit-me1') throw new Error('Only fit-me1 is allowed.');

const bucketName = arg('bucket', `${project}.firebasestorage.app`);
initializeApp({ credential: applicationDefault(), projectId: project, storageBucket: bucketName });
const name = `FitMe-v${version}.apk`;
const bucket = getStorage().bucket();
await bucket.upload(apk, {
  destination: `releases/${name}`,
  resumable: true,
  metadata: { contentType: 'application/vnd.android.package-archive', contentDisposition: `attachment; filename="${name}"`, cacheControl: 'public, max-age=86400' },
});
const apkUrl = `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(`releases/${name}`)}?alt=media`;
const sizeMB = Math.round((statSync(apk).size / 1048576) * 10) / 10;
const releaseDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date());
const doc = getFirestore().doc('app_config/android');
const before = (await doc.get()).data() ?? null;
await doc.set(
  {
    latestVersionName: version,
    latestVersionCode: code,
    minSupportedVersionCode: min,
    apkUrl,
    fileSizeMB: sizeMB,
    releaseDate,
    releaseNotes: arg('notes', null),
    updatedAt: FieldValue.serverTimestamp(),
  },
  { merge: true },
);
console.log(JSON.stringify({ uploaded: `releases/${name}`, apkUrl, sizeMB, releaseDate, previous: before && { version: before.latestVersionName, code: before.latestVersionCode, apkUrl: before.apkUrl } }, null, 2));

// --notify: "FitMe <version> is ready" push + inbox, once per version (functions/src/releases/announce.ts; needs
// `npm --prefix functions run build` first).
if (process.argv.includes('--notify')) {
  const { getMessaging } = req('firebase-admin/messaging');
  const { announceRelease } = req('./lib/releases/announce.js');
  const { deliverNotification } = req('./lib/admin/notify.js');
  const r = await announceRelease(getFirestore(), getMessaging(), { versionName: version, versionCode: code });
  if (r.sent) await deliverNotification(`release-android-${code}`);
  console.log(JSON.stringify({ notified: r }));
}
