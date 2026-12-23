import { requestPointsClaim } from './points';
import { track } from '../lib/track';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  getDocs,
  limit as qLimit,
  orderBy,
  type Unsubscribe,
} from 'firebase/firestore';
import { withTimeout } from '../lib/capabilities';
import { db } from '../lib/firebase';
import { localDate, localMinutes } from '../domain/dates';
import type { LogCollection } from '../domain/models';
import { currentUid, useSession } from './session';
import { reportError } from '../lib/errors';

/**
 * Offline writes stay queued and never fail here; a write fails only when the server rejects it (for example the
 * data is not allowed by the Security Rules). Tell the user instead of losing the change silently (audit D3).
 */
export function writeFailed(context: string) {
  return (e: unknown) => {
    reportError(e, `write.${context}`);
    void Promise.all([import('../components/ui/Toast'), import('../lib/i18n')]).then(([{ toast }, { default: i18n }]) =>
      toast(i18n.t('errors.writeRejected'), 'error'),
    );
  };
}

export type RecordCollection = LogCollection | 'plans' | 'schedule' | 'habits' | 'savedMeals' | 'recipes' | 'customFoods' | 'healthDaily' | 'progressPhotos' | 'yogaRoutines' | 'glucoseLogs' | 'medications' | 'medicationDoses' | 'mealPlans' | 'fitnessPlans' | 'favoriteFoods';
type Source = 'manual' | 'ai' | 'device' | 'import';

export const userTz = () => useSession.getState().profile?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const today = () => localDate(Date.now(), userTz());

export function newId(c: RecordCollection): string {
  return doc(collection(db(), `users/${currentUid()}/${c}`)).id;
}

/**
 * Creates a record with the required base fields (PRD section 13). Writes go to the local cache
 * first and sync when online, so this resolves immediately offline.
 */
/** Records that can earn FitMe Points: after one is saved, the server is asked to check (debounced, silent). */
const POINT_COLLECTIONS = new Set<string>(['foodLogs', 'waterLogs', 'stepLogs', 'sleepLogs', 'workoutLogs']);

export async function createRecord<T extends object>(
  c: RecordCollection,
  data: T,
  opts: { date?: string; source?: Source; status?: string; id?: string } = {},
) {
  const { id, uid, rec } = buildRecord(c, data, opts);
  setDoc(doc(db(), `users/${uid}/${c}/${id}`), rec).catch(writeFailed(c));
  if (POINT_COLLECTIONS.has(c)) requestPointsClaim();
  if (c === 'foodLogs') track('food_logged');
  else if (c === 'waterLogs') track('water_logged');
  return id;
}

/**
 * Saves a new record in place of an old one in a single atomic write (December 2026): the old one is marked deleted
 * only together with the new one being saved, so a rejected save can never lose the original. Works offline too
 * (the batch is queued as one unit).
 */
export async function replaceRecord<T extends object>(
  c: RecordCollection,
  oldId: string,
  data: T,
  opts: { date?: string; source?: Source; status?: string } = {},
) {
  const { id, uid, rec } = buildRecord(c, data, opts);
  const batch = writeBatch(db());
  batch.set(doc(db(), `users/${uid}/${c}/${id}`), rec);
  batch.update(doc(db(), `users/${uid}/${c}/${oldId}`), { status: 'deleted', updatedAt: serverTimestamp() });
  batch.commit().catch(writeFailed(c));
  return id;
}

/**
 * Creates several records in one atomic write: copying a meal adds all of its foods or none of them, never half.
 * Always new records; nothing that exists is changed. Resolves at once, like createRecord, and syncs when online.
 */
export async function createRecords<T extends object>(c: RecordCollection, items: T[], opts: { date?: string; source?: Source } = {}): Promise<string[]> {
  if (!items.length) return [];
  const batch = writeBatch(db());
  const ids = items.map((data) => {
    const { id, uid, rec } = buildRecord(c, data, opts);
    batch.set(doc(db(), `users/${uid}/${c}/${id}`), rec);
    return id;
  });
  batch.commit().catch(writeFailed(c));
  if (POINT_COLLECTIONS.has(c)) requestPointsClaim();
  return ids;
}

/** Soft delete of several records in one write (undo of a copied meal). */
export async function softDeleteMany(c: RecordCollection, ids: string[]) {
  const batch = writeBatch(db());
  for (const id of ids) batch.update(doc(db(), `users/${currentUid()}/${c}/${id}`), { status: 'deleted', updatedAt: serverTimestamp() });
  batch.commit().catch(writeFailed(c));
}

function buildRecord<T extends object>(c: RecordCollection, data: T, opts: { date?: string; source?: Source; status?: string; id?: string }) {
  const uid = currentUid();
  const id = opts.id ?? newId(c);
  const rec = {
    // Local time of day (minutes) so entries can show and edit their time; callers may override.
    timeMinutes: localMinutes(Date.now(), userTz()),
    ...data,
    id,
    uid,
    date: opts.date ?? today(),
    tz: userTz(),
    source: opts.source ?? 'manual',
    status: opts.status ?? 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  return { id, uid, rec };
}

/**
 * Create-or-update for records with a stable id (device sync: one record per day or per platform sample).
 * Updating keeps uid and createdAt, which Security Rules require, so a second sync does not fail.
 *
 * Never waits for the server (December 2026): the write goes to the local cache at once and is sent when online,
 * like createRecord, so a sync on a slow or missing connection cannot hang. With keepDeleted (device sync), a row the
 * user deleted stays deleted instead of coming back on the next sync. Returns false when nothing was written.
 */
export async function upsertRecord<T extends object>(c: RecordCollection, id: string, data: T, opts: UpsertOpts): Promise<boolean> {
  return (await upsertRecordStatus(c, id, data, opts)) === 'written';
}

export type UpsertOpts = { date: string; source: Source; keepDeleted?: boolean; known?: KnownRecords | null };
/** Like upsertRecord, telling why nothing was written: the user deleted that row, or it could not be read now. */
export async function upsertRecordStatus<T extends object>(
  c: RecordCollection,
  id: string,
  data: T,
  opts: UpsertOpts,
): Promise<'written' | 'deleted' | 'skipped'> {
  const uid = currentUid();
  const ref = doc(db(), `users/${uid}/${c}/${id}`);
  let exists: boolean;
  let status: unknown;
  if (opts.known) {
    // Read once for the whole range by prefetchRange: no read per record.
    exists = opts.known.has(id);
    status = opts.known.get(id);
  } else {
    try {
      const snap = await withTimeout(getDoc(ref), 5000, 'record_read');
      exists = snap.exists();
      status = exists ? snap.get('status') : undefined;
    } catch {
      // Slow, offline and not cached, or unavailable: skip it (December 2026). Writing blind could reset createdAt
      // (Security Rules reject that) or bring back a row the user deleted; the next sync writes it.
      return 'skipped';
    }
  }
  if (exists) {
    if (opts.keepDeleted && status === 'deleted') return 'deleted';
    updateDoc(ref, { ...data, status: 'active', updatedAt: serverTimestamp() }).catch(writeFailed(c));
  } else {
    setDoc(ref, {
      ...data,
      id,
      uid,
      date: opts.date,
      tz: userTz(),
      source: opts.source,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(writeFailed(c));
  }
  return 'written';
}

/** Ids (with their status) of the records stored between two dates, read in one query; null when it can't be read. */
export type KnownRecords = Map<string, unknown>;
export async function prefetchRange(c: RecordCollection, from: string, to: string): Promise<KnownRecords | null> {
  try {
    const q = query(collection(db(), `users/${currentUid()}/${c}`), where('date', '>=', from), where('date', '<=', to));
    const snap = await withTimeout(getDocs(q), 8000, 'record_range');
    // Answered from the local cache only (offline): it may miss rows on the server, so fall back to skipping.
    if (snap.metadata.fromCache) return null;
    return new Map(snap.docs.map((d) => [d.id, d.get('status')]));
  } catch {
    return null;
  }
}

export async function updateRecord(c: RecordCollection, id: string, patch: Record<string, unknown>) {
  updateDoc(doc(db(), `users/${currentUid()}/${c}/${id}`), { ...patch, updatedAt: serverTimestamp() }).catch(writeFailed(c));
}

/** Soft delete so it can be undone; deleted records are hidden everywhere. */
export const softDelete = (c: RecordCollection, id: string) => updateRecord(c, id, { status: 'deleted' });
export const restore = (c: RecordCollection, id: string, status = 'active') => updateRecord(c, id, { status });

/** Live subscription to records between two local dates (inclusive), excluding deleted ones. */
export function subscribeRange<T>(
  c: RecordCollection,
  from: string,
  to: string,
  cb: (rows: T[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  const q = query(collection(db(), `users/${currentUid()}/${c}`), where('date', '>=', from), where('date', '<=', to));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as T & { status: string }).filter((r) => r.status !== 'deleted')),
    (e) => onError?.(e),
  );
}

export function subscribeAll<T>(
  c: RecordCollection,
  cb: (rows: T[]) => void,
  max = 200,
  onError?: (e: Error) => void,
): Unsubscribe {
  const q = query(collection(db(), `users/${currentUid()}/${c}`), orderBy('date', 'desc'), qLimit(max));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as T & { status: string }).filter((r) => r.status !== 'deleted')),
    (e) => onError?.(e),
  );
}

export async function fetchRange<T>(c: RecordCollection, from: string, to: string): Promise<T[]> {
  const q = query(collection(db(), `users/${currentUid()}/${c}`), where('date', '>=', from), where('date', '<=', to));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as T & { status: string }).filter((r) => r.status !== 'deleted');
}
