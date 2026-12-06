/**
 * Read-only Firebase audit for fit-me1 (run by .github/workflows/firebase-ops.yml with the deploy service account).
 *
 * The repository is PUBLIC, so this prints ONLY totals: no user ids, no emails, no file names under users/.
 * It never writes or deletes anything.
 *
 * Reports: Storage buckets and top-level paths (files, bytes, newest change), users/{uid}/... grouped by folder with
 * the number of owners and how many of them no longer exist in Firebase Auth (orphaned); Firestore top-level
 * collections with document counts; Auth user counts (guests, email, test-looking accounts by pattern).
 * Usage: node lib/scripts/ops-audit.js --project fit-me1
 */
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const project = arg('project') ?? 'fit-me1';
if (!getApps().length) initializeApp({ projectId: project });

/** Accounts created by automated tests (CI / e2e / emulator seeds), by email pattern only. */
export const TEST_EMAIL = /(@example\.(com|org|net)$|@test\.(com|local)$|^(e2e|ci|test|qa|playwright)[-+._]?\w*@|\+(e2e|ci|test|qa)\d*@)/i;

const mb = (b: number) => `${(b / 1024 / 1024).toFixed(2)} MB`;

interface Agg {
  files: number;
  bytes: number;
  newest: string;
}
const add = (m: Map<string, Agg>, k: string, size: number, updated: string) => {
  const a = m.get(k) ?? { files: 0, bytes: 0, newest: '' };
  a.files++;
  a.bytes += size;
  if (updated > a.newest) a.newest = updated;
  m.set(k, a);
};

async function authUids(): Promise<{ uids: Set<string>; total: number; anonymous: number; email: number; phone: number; test: number; testDomains: Map<string, number> }> {
  const uids = new Set<string>();
  let anonymous = 0;
  let email = 0;
  let phone = 0;
  let test = 0;
  const testDomains = new Map<string, number>();
  let token: string | undefined;
  do {
    const page = await getAuth().listUsers(1000, token);
    for (const u of page.users) {
      uids.add(u.uid);
      if (!u.providerData.length) anonymous++;
      if (u.email) email++;
      if (u.phoneNumber) phone++;
      if (u.email && TEST_EMAIL.test(u.email)) {
        test++;
        const d = u.email.split('@')[1] ?? '';
        testDomains.set(d, (testDomains.get(d) ?? 0) + 1);
      }
    }
    token = page.pageToken;
  } while (token);
  return { uids, total: uids.size, anonymous, email, phone, test, testDomains };
}

async function storageAudit(uids: Set<string>, buckets: string[]) {
  for (const name of buckets) {
    console.log(`\n### Bucket ${name}`);
    let files;
    try {
      [files] = await getStorage().bucket(name).getFiles({ autoPaginate: true });
    } catch (e) {
      console.log(`cannot list: ${(e as Error).message.slice(0, 200)}`);
      continue;
    }
    const top = new Map<string, Agg>();
    const userFolders = new Map<string, Agg>();
    const owners = new Set<string>();
    const orphanOwners = new Set<string>();
    const orphan = new Map<string, Agg>();
    let total = 0;
    for (const f of files) {
      const size = Number(f.metadata.size ?? 0);
      const updated = String(f.metadata.updated ?? '');
      total += size;
      const parts = f.name.split('/');
      const t = parts.length > 1 ? `${parts[0]}/` : '(root files)';
      if (parts[0] === 'users' && parts.length >= 3) {
        const uid = parts[1];
        const folder = parts.length > 3 ? parts[2] : '(files directly in users/{uid})';
        add(userFolders, folder, size, updated);
        owners.add(uid);
        if (!uids.has(uid)) {
          orphanOwners.add(uid);
          add(orphan, folder, size, updated);
        }
        add(top, 'users/', size, updated);
      } else if (parts.length > 2) {
        add(top, `${parts[0]}/${parts[1]}/`, size, updated);
      } else add(top, t, size, updated);
    }
    console.log(`total: ${files.length} files, ${mb(total)}`);
    console.log('| Path | Files | Size | Newest change |');
    console.log('|---|---|---|---|');
    for (const [k, a] of [...top].sort()) console.log(`| ${k} | ${a.files} | ${mb(a.bytes)} | ${a.newest.slice(0, 10)} |`);
    if (owners.size) {
      console.log(`users/: ${owners.size} owners, of which ${orphanOwners.size} no longer exist in Auth (orphaned)`);
      console.log('| users/{uid}/ folder | Files | Size | Orphaned files | Orphaned size |');
      console.log('|---|---|---|---|---|');
      for (const [k, a] of [...userFolders].sort()) {
        const o = orphan.get(k);
        console.log(`| ${k} | ${a.files} | ${mb(a.bytes)} | ${o?.files ?? 0} | ${mb(o?.bytes ?? 0)} |`);
      }
    }
  }
}

async function firestoreAudit() {
  console.log('\n### Firestore top-level collections');
  const cols = await getFirestore().listCollections();
  console.log('| Collection | Documents |');
  console.log('|---|---|');
  for (const c of cols) {
    let n: number | string;
    try {
      n = (await c.count().get()).data().count;
    } catch (e) {
      n = `error: ${(e as Error).message.slice(0, 80)}`;
    }
    console.log(`| ${c.id} | ${n} |`);
  }
}

(async () => {
  console.log(`# Firebase audit for ${project} (${new Date().toISOString()})`);
  const a = await authUids().catch((e) => {
    console.log(`Auth: cannot list users: ${(e as Error).message.slice(0, 200)}`);
    return null;
  });
  if (a) {
    console.log('\n### Auth users');
    console.log(`total ${a.total}, guests (no sign-in method) ${a.anonymous}, with email ${a.email}, with phone ${a.phone}`);
    console.log(`test-looking emails (pattern): ${a.test} ${[...a.testDomains].map(([d, n]) => `${d}:${n}`).join(' ')}`);
  }
  const buckets = (arg('buckets') ?? '').split(',').filter(Boolean);
  if (buckets.length) await storageAudit(a?.uids ?? new Set(), buckets);
  await firestoreAudit().catch((e) => console.log(`Firestore: ${(e as Error).message.slice(0, 200)}`));
})().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
