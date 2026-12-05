import { create } from 'zustand';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useSession } from '../../data/session';
import { reportError } from '../../lib/errors';
import { useLive } from '../../data/notify';
import type { YogaStep } from '../../domain/yoga';
import { markSet, pauseRun, resumeRun, skipBlock, startRun, stopRun, type TimerPlan, type TimerRun } from '../../domain/timer';

/** What is being timed, so the finished run can be saved as a workout with the right name and calories. */
export interface TimerMeta {
  /** Preset id, or 'custom'. */
  presetId: string;
  /** Display name at start (already translated). */
  name: string;
  /** Workout category for the calorie estimate (MET table). */
  category: string;
  /** Guided yoga session (Phase 4): the poses of each step, matched to the timer's rounds. */
  yoga?: { kind: 'sequence' | 'routine'; id: string; steps: YogaStep[] };
}

export interface ActiveTimer {
  run: TimerRun;
  meta: TimerMeta;
}

const KEY = 'fitme_active_timer';
/** A run older than this is not offered again after a restart. */
const MAX_AGE_MS = 12 * 3600 * 1000;

function readLocal(): ActiveTimer | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null') as ActiveTimer | null;
    return v && Date.now() - v.run.startedAt < MAX_AGE_MS ? v : null;
  } catch {
    return null;
  }
}

/**
 * The running timer is kept in two places so it survives the app being closed: this device (instant) and the
 * user's own Firestore settings document `settings/activeTimer` (survives a reinstall or another device). Only the
 * plan and timestamps are stored, never a ticking counter: the state is recomputed from them (src/domain/timer.ts).
 */
function persist(a: ActiveTimer | null) {
  try {
    if (a) localStorage.setItem(KEY, JSON.stringify(a));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the Firestore copy still works */
  }
  const uid = useSession.getState().user?.uid;
  if (!uid) return;
  const ref = doc(db(), `users/${uid}/settings/activeTimer`);
  const p = a ? setDoc(ref, { uid, ...JSON.parse(JSON.stringify(a)), updatedAt: serverTimestamp() }) : deleteDoc(ref);
  p.catch((e) => reportError(e, 'timer.persist'));
}

interface TimerStore {
  active: ActiveTimer | null;
  start: (plan: TimerPlan, meta: TimerMeta, now?: number) => void;
  pause: (now?: number) => void;
  resume: (now?: number) => void;
  mark: (now?: number) => void;
  skip: (now?: number) => void;
  stop: (now?: number) => void;
  discard: () => void;
  /** After sign-in: picks up a run saved by this account on another device or before a reinstall. */
  restoreFromCloud: () => Promise<void>;
}

export const useTimer = create<TimerStore>((set, get) => {
  const update = (fn: (r: TimerRun) => TimerRun) => {
    const a = get().active;
    if (!a) return;
    const run = fn(a.run);
    if (run === a.run) return;
    const next = { ...a, run };
    set({ active: next });
    persist(next);
  };
  return {
    active: readLocal(),
    start: (plan, meta, now = Date.now()) => {
      const next = { run: startRun(plan, now), meta };
      set({ active: next });
      persist(next);
    },
    pause: (now = Date.now()) => update((r) => pauseRun(r, now)),
    resume: (now = Date.now()) => update((r) => resumeRun(r, now)),
    mark: (now = Date.now()) => update((r) => markSet(r, now)),
    skip: (now = Date.now()) => update((r) => skipBlock(r, now)),
    stop: (now = Date.now()) => update((r) => stopRun(r, now)),
    discard: () => {
      // The Nova Bar / live notification stays while the timer runs with this sheet closed; remove it now.
      useLive.getState().clear('timer');
      set({ active: null });
      persist(null);
    },
    restoreFromCloud: async () => {
      if (get().active) return;
      const uid = useSession.getState().user?.uid;
      if (!uid) return;
      try {
        const snap = await getDoc(doc(db(), `users/${uid}/settings/activeTimer`));
        const v = snap.data() as (ActiveTimer & { uid: string }) | undefined;
        if (!v?.run?.startedAt || Date.now() - v.run.startedAt > MAX_AGE_MS || get().active) return;
        const restored = { run: v.run, meta: v.meta };
        set({ active: restored });
        persist(restored);
      } catch (e) {
        reportError(e, 'timer.restore');
      }
    },
  };
});
