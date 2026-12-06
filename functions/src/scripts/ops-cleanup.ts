/**
 * Safe Firebase clean-up for fit-me1 (run by .github/workflows/firebase-ops.yml). Dry run unless --apply is given.
 * The repository is public: prints totals and public release file names only (no user ids or emails).
 *
 * 1. Storage releases/: keeps the APK that app_config/android.apkUrl points to and the newest APK. Older APKs are
 *    copied to the backup bucket, the copy is checked (size and MD5), then the original is deleted.
 * 2. Storage users/{uid}/...: files whose owner no longer exists in Firebase Auth (orphaned) are backed up and
 *    deleted the same way. Files of existing accounts are never touched.
 * 3. Auth: accounts created by the automated live tests (fitme-*-<time>, live-check-<time> and the Android release
 *    robot qa-android-<run>@example.com,
 *    a reserved test domain) are deleted with all their data, after a JSON backup of their Firestore documents.
 * Usage: node lib/scripts/ops-cleanup.js --project fit-me1 --bucket fit-me1.firebasestorage.app
 *        --backup-bucket fit-me1-backups --backup-prefix storage-cleanup-20261206 [--apply]
 */
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { deleteUserData } from '../account/deleteAccount';

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const project = arg('project') ?? 'fit-me1';
const APPLY = process.argv.includes('--apply');
if (!getApps().length) initializeApp({ projectId: project, storageBucket: arg('bucket') ?? `${project}.firebasestorage.app` });

/** Emails made by e2e/*.cjs live runs only. example.com is reserved (RFC 2606): no real person can own it. */
export const AUTOMATED_TEST_EMAIL = /^((fitme-[a-z0-9 _.()-]+|live-check)-\d{12,}|qa-android(-f21)?-\d{9,}(-\d{2})?)@example\.com$/i;
/** Letters to a/A and digits to 9, so the log shows the shape of an address but not the address. */
const shape = (e: string) => e.replace(/[a-z]/g, 'a').replace(/[A-Z]/g, 'A').replace(/\d/g, '9');

const mb = (b: number) => `${(b / 1024 / 1024).toFixed(2)} MB`;

async function backupAndDelete(srcBucket: string, names: string[], backupBucket: string, prefix: string) {
  const src = getStorage().bucket(srcBucket);
  const dst = getStorage().bucket(backupBucket);
  let bytes = 0;
  let done = 0;
  for (const name of names) {
    const f = src.file(name);
    const [meta] = await f.getMetadata();
    bytes += Number(meta.size ?? 0);
    if (!APPLY) continue;
    const target = dst.file(`${prefix}/${srcBucket}/${name}`);
    await f.copy(target);
    const [copy] = await target.getMetadata();
    if (copy.size !== meta.size || copy.md5Hash !== meta.md5Hash) throw new Error(`backup check failed for a file in ${srcBucket}`);
    await f.delete();
    done++;
  }
  return { files: names.length, bytes, deleted: done };
}

async function dumpDoc(ref: DocumentReference, out: Record<string, unknown>) {
  const snap = await ref.get();
  if (snap.exists) out[ref.path] = snap.data();
  for (const c of await ref.listCollections()) {
    for (const d of (await c.get()).docs) await dumpDoc(d.ref, out);
  }
}

async function section(name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.log(`${name}: BLOCKED - ${(e as Error).message.slice(0, 200)}`);
  }
}

const plain = (v: unknown): unknown =>
  v instanceof Timestamp ? v.toDate().toISOString() : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;

(async () => {
  const bucket = arg('bucket') ?? `${project}.firebasestorage.app`;
  const backupBucket = arg('backup-bucket') ?? `${project}-backups`;
  const prefix = arg('backup-prefix') ?? `storage-cleanup-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
  console.log(`# Clean-up ${APPLY ? 'APPLY' : 'DRY RUN'} for ${project}; backup to gs://${backupBucket}/${prefix}/`);

  // Auth accounts (needed for orphan detection).
  const uids = new Set<string>();
  const testUids: string[] = [];
  const otherExample: string[] = [];
  let token: string | undefined;
  do {
    const page = await getAuth().listUsers(1000, token);
    for (const u of page.users) {
      uids.add(u.uid);
      if (u.email && AUTOMATED_TEST_EMAIL.test(u.email)) testUids.push(u.uid);
      else if (u.email && /@example\.(com|org|net)$/i.test(u.email)) otherExample.push(shape(u.email.split('@')[0]));
    }
    token = page.pageToken;
  } while (token);

  // 1. Release APKs.
  const [files] = await getStorage().bucket(bucket).getFiles({ autoPaginate: true });
  const apks = files.filter((f) => f.name.startsWith('releases/') && f.name.endsWith('.apk'));
  const apkUrl = String((await getFirestore().doc('app_config/android').get()).get('apkUrl') ?? '');
  const newest = [...apks].sort((a, b) => String(b.metadata.updated ?? '').localeCompare(String(a.metadata.updated ?? '')))[0];
  const keepApk = new Set<string>();
  if (newest) keepApk.add(newest.name);
  for (const a of apks) if (apkUrl.includes(encodeURIComponent(a.name)) || apkUrl.includes(a.name)) keepApk.add(a.name);
  console.log(`\n## releases/ (public files)`);
  console.log(`apkUrl in app_config/android points to: ${apkUrl ? apkUrl.replace(/\?.*$/, '').split('/').pop() : '(not set)'}`);
  for (const a of apks) console.log(`- ${a.name} ${mb(Number(a.metadata.size ?? 0))} ${String(a.metadata.updated ?? '').slice(0, 10)} ${keepApk.has(a.name) ? 'KEEP' : 'UNUSED'}`);
  const oldApks = apks.filter((a) => !keepApk.has(a.name)).map((a) => a.name);
  await section('old APKs', async () => {
    const r1 = await backupAndDelete(bucket, oldApks, backupBucket, prefix);
    console.log(`old APKs: ${r1.files} files, ${mb(r1.bytes)}, deleted ${r1.deleted}`);
  });

  // 2. Orphaned user files.
  const orphaned = files.filter((f) => f.name.startsWith('users/') && f.name.split('/').length >= 3 && !uids.has(f.name.split('/')[1])).map((f) => f.name);
  console.log(`\n## orphaned users/ files: ${orphaned.length}`);
  if (orphaned.length) {
    await section('orphaned files', async () => {
      const r2 = await backupAndDelete(bucket, orphaned, backupBucket, prefix);
      console.log(`orphaned users/ files: ${r2.files} files, ${mb(r2.bytes)}, deleted ${r2.deleted}`);
    });
  }

  // 3. Automated test accounts.
  console.log(`\n## automated test accounts (@example.com from e2e runs): ${testUids.length}`);
  if (otherExample.length) console.log(`other @example.* accounts (not touched), address shapes: ${otherExample.join(' | ')}`);
  let deletedAccounts = 0;
  for (const [n, uid] of testUids.entries()) {
    try {
    const out: Record<string, unknown> = {};
    await dumpDoc(getFirestore().doc(`users/${uid}`), out);
    for (const c of ['access', 'entitlements', 'storeWaitlist', 'planInterest', 'accountCountry', 'staff']) {
      const d = await getFirestore().doc(`${c}/${uid}`).get();
      if (d.exists) out[d.ref.path] = d.data();
    }
    const [userFiles] = await getStorage().bucket(bucket).getFiles({ prefix: `users/${uid}/` });
    const testFiles = await getStorage().bucket(bucket).getFiles({ prefix: `testimonials/${uid}/` }).then(([f]) => f);
    console.log(`  account ${n + 1}: ${Object.keys(out).length} documents, ${userFiles.length + testFiles.length} files`);
    if (!APPLY) continue;
    const json = JSON.stringify(plain(out));
    try {
      await getStorage().bucket(backupBucket).file(`${prefix}/auth-test-accounts/${uid}.json`).save(json, { contentType: 'application/json' });
    } catch {
      // Storage writes can be blocked (for example billing): keep the backup in a server-only Firestore collection instead.
      if (json.length > 900_000) throw new Error('backup too large for Firestore; account skipped');
      await getFirestore().doc(`opsBackups/${prefix}/testAccounts/${uid}`).set({ json, savedAt: new Date().toISOString() });
      console.log('  backup saved to Firestore opsBackups (Storage not writable)');
    }
    if (userFiles.length + testFiles.length) await backupAndDelete(bucket, [...userFiles, ...testFiles].map((f) => f.name), backupBucket, prefix);
    for (const c of ['access', 'staff']) await getFirestore().doc(`${c}/${uid}`).delete();
    await deleteUserData(uid);
    deletedAccounts++;
    } catch (e) {
      console.log(`  account skipped: ${(e as Error).message.slice(0, 160)}`);
    }
  }
  console.log(`test accounts deleted: ${deletedAccounts}`);

  const [after] = await getStorage().bucket(bucket).getFiles({ autoPaginate: true });
  const total = (l: typeof files) => l.reduce((a, f) => a + Number(f.metadata.size ?? 0), 0);
  console.log(`\n## ${bucket}: before ${files.length} files ${mb(total(files))}; now ${after.length} files ${mb(total(after))}`);
})().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
