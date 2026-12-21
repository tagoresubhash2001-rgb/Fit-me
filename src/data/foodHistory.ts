import { collection, getDocs, limit, orderBy, query, startAfter, type QueryDocumentSnapshot } from 'firebase/firestore';
import { create } from 'zustand';
import { db } from '../lib/firebase';
import type { FoodLog } from '../domain/models';
import { currentUid } from './session';

export type HistoryEntry = FoodLog & { id: string; date: string; status: string };

/** Entries read per page. One page is about two weeks of logging. */
const PAGE = 150;

interface HistoryState {
  uid: string | null;
  rows: HistoryEntry[];
  loading: boolean;
  error: boolean;
  /** False when the oldest entry has been read. */
  more: boolean;
}
const EMPTY: HistoryState = { uid: null, rows: [], loading: false, error: false, more: true };
export const useFoodHistoryStore = create<HistoryState>(() => EMPTY);

let cursor: QueryDocumentSnapshot | null = null;

/**
 * Reads the user's past food entries, newest first, one page at a time. Pages stay in memory for the session, so
 * opening the food page again costs no reads; today's entries come from the live listener instead.
 */
export async function loadFoodHistory(next = false): Promise<void> {
  const uid = currentUid();
  const s = useFoodHistoryStore.getState();
  const same = s.uid === uid;
  if (same && (s.loading || !s.more || (!next && s.rows.length > 0))) return;
  if (!same) cursor = null;
  useFoodHistoryStore.setState({ ...(same ? s : { ...EMPTY, uid }), loading: true, error: false });
  try {
    const base = query(collection(db(), `users/${uid}/foodLogs`), orderBy('date', 'desc'), limit(PAGE));
    const snap = await getDocs(cursor ? query(base, startAfter(cursor)) : base);
    // Signed out or switched account while reading: never mix two people's food.
    if (useFoodHistoryStore.getState().uid !== uid || currentUid() !== uid) return;
    cursor = snap.docs[snap.docs.length - 1] ?? cursor;
    const rows = snap.docs.map((d) => d.data() as HistoryEntry).filter((r) => r.status === 'active');
    useFoodHistoryStore.setState((x) => ({ ...x, rows: [...x.rows, ...rows], loading: false, more: snap.docs.length === PAGE }));
  } catch {
    if (useFoodHistoryStore.getState().uid === uid) useFoodHistoryStore.setState((x) => ({ ...x, loading: false, error: true }));
  }
}

/** Forget what was read (sign-out, or after entries of an earlier day changed). */
export function resetFoodHistory() {
  cursor = null;
  useFoodHistoryStore.setState(EMPTY, true);
}

/** Puts the live entries of one day into the pages already read, so edits and new entries show at once. */
export function syncHistoryDay(date: string, live: HistoryEntry[]) {
  const s = useFoodHistoryStore.getState();
  if (!s.rows.length && s.more) return; // not read yet: the first page will include them
  useFoodHistoryStore.setState({ rows: [...s.rows.filter((r) => r.date !== date), ...live] });
}
