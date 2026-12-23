/**
 * Offboarding without Cloud Functions (Phase 8, DPDP / GDPR).
 *
 * The server functions `exportData` and `deleteAccount` stay the first choice. When they cannot be reached (for
 * example while Cloud Functions are not deployed), the app does the same work itself, using only what the user's own
 * Security Rules allow: owner-only reads and deletes under users/{uid}, the user's own waitlist and plan-interest
 * documents, and their own files in Storage. Server-only records (entitlements, billing, usage counters) cannot be
 * deleted from the app; they hold no health data and are removed by the server clean-up when functions run.
 */
import { collection, doc, getDoc, getDocs, Timestamp, writeBatch } from 'firebase/firestore';
import { db, storage } from '../lib/firebase';

/** Every owner-only collection under users/{uid} (must match firestore.rules). */
export const USER_COLLECTIONS = [
  'foodLogs', 'waterLogs', 'workoutLogs', 'weightLogs', 'sleepLogs', 'stepLogs',
  'plans', 'schedule', 'habits', 'reports', 'savedMeals', 'recipes', 'customFoods', 'healthDaily', 'progressPhotos',
  'yogaRoutines', 'glucoseLogs', 'medications', 'medicationDoses', 'mealPlans', 'fitnessPlans', 'favoriteFoods', 'inbox',
] as const;
/** Settings documents under users/{uid}/settings (must match firestore.rules). */
export const SETTINGS_DOCS = ['consents', 'notifications', 'devices', 'privacy', 'activeTimer', 'yogaSafety', 'glucose', 'careConsent'] as const;

/** Firestore values to plain JSON (timestamps to ISO strings). */
export function toPlain(v: unknown): unknown {
  if (v instanceof Timestamp) return v.toDate().toISOString();
  if (Array.isArray(v)) return v.map(toPlain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toPlain(x)]));
  return v;
}

type Row = Record<string, unknown>;
export type ExportData = Record<string, unknown> & { exportedAt: string; uid: string };

async function readAll(uid: string, c: string): Promise<Row[]> {
  const snap = await getDocs(collection(db(), `users/${uid}/${c}`));
  return snap.docs.map((d) => ({ id: d.id, ...(toPlain(d.data()) as Row) }));
}
async function readOne(path: string): Promise<unknown> {
  try {
    const d = await getDoc(doc(db(), path));
    return d.exists() ? toPlain(d.data()) : null;
  } catch {
    return null; // not readable for this user: nothing to export
  }
}

/** Collects everything the user can read about themselves, in the same shape as the server export. */
export async function collectExport(uid: string): Promise<ExportData> {
  const out: ExportData = { exportedAt: new Date().toISOString(), uid, exportedBy: 'app' };
  // All reads at once: one after another takes minutes on a slow connection.
  const [profile, lists, settingsList, threads, entitlement, storeWaitlist, planInterest, careTeam] = await Promise.all([
    readOne(`users/${uid}`),
    Promise.all(USER_COLLECTIONS.map((c) => readAll(uid, c))),
    Promise.all(SETTINGS_DOCS.map((s) => readOne(`users/${uid}/settings/${s}`))),
    readAll(uid, 'aiThreads').catch(() => [] as Row[]),
    readOne(`entitlements/${uid}`),
    readOne(`storeWaitlist/${uid}`),
    readOne(`planInterest/${uid}`),
    readOne(`careAssignments/${uid}`),
  ]);
  out.profile = profile;
  USER_COLLECTIONS.forEach((c, i) => (out[c] = lists[i]));
  // FitMe Points: readable by the owner, written and deleted only by the server (see firestore.rules).
  out.points = await readAll(uid, 'points').catch(() => [] as Row[]);
  out.settings = Object.fromEntries(SETTINGS_DOCS.map((s, i) => [s, settingsList[i]]));
  out.aiThreads = threads;
  const messages = await Promise.all(threads.map((t) => readAll(uid, `aiThreads/${t.id}/messages`).catch(() => [] as Row[])));
  threads.forEach((t, i) => (out[`aiThreads/${t.id}/messages`] = messages[i]));
  out.entitlement = entitlement;
  out.storeWaitlist = storeWaitlist;
  out.planInterest = planInterest;
  out.careTeam = careTeam;
  return out;
}

const csvCell = (v: unknown): string => {
  const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * One spreadsheet-friendly CSV of every record: one row per record and field
 * (collection, id, date, field, value). Long format keeps every collection in one file with no lost fields.
 */
export function exportToCsv(data: ExportData): string {
  const lines = ['collection,id,date,field,value'];
  const add = (c: string, id: string, date: unknown, rec: Row) => {
    for (const [k, v] of Object.entries(rec)) {
      if (k === 'id') continue;
      lines.push([c, id, date ?? '', k, v].map(csvCell).join(','));
    }
  };
  for (const [key, val] of Object.entries(data)) {
    if (Array.isArray(val)) val.forEach((r: Row, i) => add(key, String(r.id ?? i), r.date, r));
    else if (val && typeof val === 'object') {
      if (key === 'settings') {
        for (const [s, v] of Object.entries(val as Row)) if (v) add('settings', s, '', v as Row);
      }
      else add(key, data.uid, '', val as Row);
    }
  }
  return lines.join('\r\n') + '\r\n';
}

export interface DeleteProgress {
  deleted: number;
}

/**
 * Deletes every document and file the user owns that the app is allowed to delete. Order: records, settings, AI
 * threads, own top-level documents, files, and the profile last (so a failure part-way leaves a profile that can be
 * deleted again). Reads run in parallel and deletes go in batches of 400. Throws on the first failure; running it
 * again continues where it stopped.
 */
export async function deleteOwnData(uid: string, onProgress?: (p: DeleteProgress) => void): Promise<DeleteProgress> {
  const p: DeleteProgress = { deleted: 0 };
  // Deletes in batches (each delete is still checked by the Security Rules); one by one is very slow on a weak network.
  const delAll = async (paths: string[]) => {
    for (let i = 0; i < paths.length; i += 400) {
      const batch = writeBatch(db());
      const part = paths.slice(i, i + 400);
      for (const path of part) batch.delete(doc(db(), path));
      await batch.commit();
      p.deleted += part.length;
      onProgress?.(p);
    }
  };
  const filePaths: string[] = [];
  const [snaps, threads, profile] = await Promise.all([
    Promise.all(USER_COLLECTIONS.map((c) => getDocs(collection(db(), `users/${uid}/${c}`)))),
    getDocs(collection(db(), `users/${uid}/aiThreads`)),
    getDoc(doc(db(), `users/${uid}`)),
  ]);
  const paths: string[] = [];
  USER_COLLECTIONS.forEach((c, i) => {
    for (const d of snaps[i].docs) {
      const path = (d.data() as { path?: unknown }).path;
      if (c === 'progressPhotos' && typeof path === 'string' && path.startsWith(`users/${uid}/`)) filePaths.push(path);
      paths.push(d.ref.path);
    }
  });
  for (const s of SETTINGS_DOCS) paths.push(`users/${uid}/settings/${s}`);
  const msgs = await Promise.all(threads.docs.map((t) => getDocs(collection(db(), `${t.ref.path}/messages`))));
  msgs.forEach((m, i) => {
    for (const d of m.docs) paths.push(d.ref.path);
    paths.push(threads.docs[i].ref.path);
  });
  await delAll(paths);
  // Own top-level documents: may not exist, and a failure here must not stop the rest.
  for (const c of ['storeWaitlist', 'planInterest']) await delAll([`${c}/${uid}`]).catch(() => undefined);
  const photoPath = (profile.data() as { photoPath?: unknown } | undefined)?.photoPath;
  if (typeof photoPath === 'string' && photoPath.startsWith(`users/${uid}/`)) filePaths.push(photoPath);
  if (filePaths.length) {
    const { ref, deleteObject } = await import('firebase/storage');
    const s = await storage();
    await Promise.all(
      filePaths.map((f) =>
        deleteObject(ref(s, f)).catch((e: { code?: string }) => {
          if (e?.code !== 'storage/object-not-found') throw e;
        }),
      ),
    );
  }
  if (profile.exists()) await delAll([`users/${uid}`]);
  return p;
}
