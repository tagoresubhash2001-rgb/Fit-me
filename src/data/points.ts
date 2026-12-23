import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { create } from 'zustand';
import { db, functions } from '../lib/firebase';
import { useSession } from './session';

/**
 * FitMe Points on the app side. The app only reads users/{uid}/points and asks the server to look at the person's
 * records ("claim"); it can never write a point (Security Rules, functions/src/member/points.ts).
 */
export const POINT_RULES = ['food_logged', 'water_goal', 'steps_goal', 'sleep_logged', 'workout_done', 'steady_week'] as const;
export type PointRule = (typeof POINT_RULES)[number];
/** Shown in "How to earn". The server holds the real values; a test keeps the two lists the same. */
export const POINT_VALUES: Record<PointRule, number> = { food_logged: 5, water_goal: 5, steps_goal: 5, sleep_logged: 3, workout_done: 5, steady_week: 20 };

export interface PointEntry {
  id: string;
  rule: PointRule;
  points: number;
  date: string;
  createdAt: number | null;
}
export interface PointsState {
  balance: number;
  lifetime: number;
  entries: PointEntry[];
  loading: boolean;
  /** True when the list could not be read (offline with nothing cached, or the rules are not deployed yet). */
  unavailable: boolean;
}

/** Balance and the newest ledger entries, live. */
export function usePoints(): PointsState {
  const uid = useSession((s) => s.user?.uid);
  const [state, setState] = useState<PointsState>({ balance: 0, lifetime: 0, entries: [], loading: true, unavailable: false });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(collection(db(), `users/${uid}/points`), orderBy('updatedAt', 'desc'), limit(1)),
      (snap) => {
        const b = snap.docs[0];
        setState((s) => ({ ...s, balance: Number(b?.get('balance') ?? 0), lifetime: Number(b?.get('lifetime') ?? 0), loading: false, unavailable: false }));
      },
      () => setState((s) => ({ ...s, loading: false, unavailable: true })),
    );
  }, [uid]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(collection(db(), `users/${uid}/points`), orderBy('createdAt', 'desc'), limit(40)),
      (snap) =>
        setState((s) => ({
          ...s,
          entries: snap.docs.map((d) => ({ id: d.id, rule: d.get('rule') as PointRule, points: Number(d.get('points') ?? 0), date: String(d.get('date') ?? ''), createdAt: d.get('createdAt')?.toMillis?.() ?? null })),
        })),
      () => undefined,
    );
  }, [uid]);
  return state;
}

/** Awards that have just arrived, for one friendly message. */
export const usePointNews = create<{ news: Array<{ rule: PointRule; points: number }>; set: (n: Array<{ rule: PointRule; points: number }>) => void }>((set) => ({
  news: [],
  set: (news) => set({ news }),
}));

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;

/**
 * Asks the server to check for new points a little later. Calls made close together become one request, a request is
 * never started while another runs, and a failure (offline, server not reachable) is silent: points are a bonus and
 * must never get in the way of logging.
 */
export function requestPointsClaim(delayMs = 4000) {
  if (typeof window === 'undefined') return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (running || !navigator.onLine) return;
    running = true;
    try {
      const r = await httpsCallable<unknown, { awarded: Array<{ rule: PointRule; points: number }> }>(functions(), 'memberAction', { timeout: 20000 })({ action: 'points.claim' });
      if (r.data.awarded?.length) usePointNews.getState().set(r.data.awarded);
    } catch {
      // nothing to show
    } finally {
      running = false;
    }
  }, delayMs);
}
