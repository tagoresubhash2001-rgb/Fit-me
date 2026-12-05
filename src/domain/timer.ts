/**
 * Workout timer engine (Phase 2). Pure functions: the state at any moment is computed from timestamps only
 * (start, pauses, set-done marks), never from a counter that ticks. So a timer is exact after the screen was
 * off, the app was in the background, or the app was closed and opened again: the saved run is enough.
 *
 * Modes:
 * - stopwatch: counts up until stopped.
 * - countdown: one block of `durationSec` (optional get-ready time first).
 * - intervals: `rounds` x (work `workSec`, rest `restSec`); no rest after the last round.
 * - sets: `sets` x (work until the user taps "set done", then rest `restSec`); no rest after the last set.
 *   Used for reps-based exercises (the work part has no fixed length).
 */
export type TimerMode = 'stopwatch' | 'countdown' | 'intervals' | 'sets' | 'sequence';

export interface TimerPlan {
  mode: TimerMode;
  /** Get-ready countdown before the first work block, in seconds (0 = none). */
  prepSec?: number;
  /** countdown */
  durationSec?: number;
  /** intervals */
  workSec?: number;
  restSec?: number;
  rounds?: number;
  /** sets */
  sets?: number;
  /** sequence: length of each step in seconds (e.g. yoga poses); `restSec` between steps. */
  steps?: number[];
}

export interface Pause {
  at: number;
  resumedAt?: number;
}

export interface TimerRun {
  plan: TimerPlan;
  startedAt: number;
  pauses: Pause[];
  /** sets mode: wall-clock times when the user marked a set as done. */
  marks: number[];
  /** Skipped rest / get-ready time: from wall-clock `at`, the active time is `ms` further on. */
  skips?: { at: number; ms: number }[];
  /** Set when the user stops early, or when the plan finished and was saved. */
  stoppedAt?: number;
}

export type TimerPhase = 'prep' | 'work' | 'rest' | 'done';

export interface TimerState {
  phase: TimerPhase;
  paused: boolean;
  /** 1-based round or set number (0 during prep). */
  round: number;
  totalRounds: number | null;
  /** Active time (pauses excluded) since start, in ms, including prep. */
  elapsedMs: number;
  /** Active time in work blocks only (what is saved as the workout duration). */
  workMs: number;
  /** Time left in the current block; null when the block has no fixed end (stopwatch, sets work). */
  remainingMs: number | null;
  /** Time spent in the current block. */
  blockElapsedMs: number;
}

export interface Block {
  phase: Exclude<TimerPhase, 'done'>;
  round: number;
  /** Active-time offsets (ms since start, pauses excluded). `end` null = open-ended. */
  start: number;
  end: number | null;
}

const sec = (v: number | undefined, min = 0, max = 24 * 3600) => Math.min(max, Math.max(min, Math.round(v ?? 0)));

/** Clamps a plan to sensible limits so a stored or typed plan can never produce a broken timer. */
export function normalizePlan(p: TimerPlan): TimerPlan {
  const prepSec = sec(p.prepSec, 0, 60);
  switch (p.mode) {
    case 'countdown':
      return { mode: 'countdown', prepSec, durationSec: sec(p.durationSec, 1) };
    case 'intervals':
      return {
        mode: 'intervals',
        prepSec,
        workSec: sec(p.workSec, 1, 3600),
        restSec: sec(p.restSec, 0, 3600),
        rounds: sec(p.rounds, 1, 100),
      };
    case 'sets':
      return { mode: 'sets', prepSec, restSec: sec(p.restSec, 0, 3600), sets: sec(p.sets, 1, 50) };
    case 'sequence': {
      const steps = (Array.isArray(p.steps) ? p.steps : []).slice(0, 100).map((v) => sec(v, 1, 1800));
      return { mode: 'sequence', prepSec, restSec: sec(p.restSec, 0, 600), steps: steps.length ? steps : [30] };
    }
    default:
      return { mode: 'stopwatch', prepSec };
  }
}

/** Active (not paused) milliseconds between the start and `t`. */
export function activeMsAt(run: Pick<TimerRun, 'startedAt' | 'pauses' | 'skips'>, t: number): number {
  let paused = 0;
  for (const p of run.pauses) {
    if (p.at >= t) break;
    paused += Math.min(p.resumedAt ?? t, t) - p.at;
  }
  const skipped = (run.skips ?? []).reduce((sum, s) => (s.at <= t ? sum + s.ms : sum), 0);
  return Math.max(0, t - run.startedAt - paused + skipped);
}

export function isPaused(run: Pick<TimerRun, 'pauses'>): boolean {
  const last = run.pauses[run.pauses.length - 1];
  return !!last && last.resumedAt === undefined;
}

/** The blocks of a run on the active-time axis. For sets mode, block ends depend on the user's marks. */
export function blocks(run: TimerRun): Block[] {
  const plan = normalizePlan(run.plan);
  const out: Block[] = [];
  let t = 0;
  const push = (phase: Block['phase'], round: number, len: number | null) => {
    out.push({ phase, round, start: t, end: len === null ? null : t + len });
    if (len !== null) t += len;
  };
  if (plan.prepSec) push('prep', 0, plan.prepSec * 1000);
  switch (plan.mode) {
    case 'stopwatch':
      push('work', 1, null);
      break;
    case 'countdown':
      push('work', 1, plan.durationSec! * 1000);
      break;
    case 'intervals':
      for (let r = 1; r <= plan.rounds!; r++) {
        push('work', r, plan.workSec! * 1000);
        if (r < plan.rounds! && plan.restSec) push('rest', r, plan.restSec * 1000);
      }
      break;
    case 'sequence':
      plan.steps!.forEach((len, i) => {
        push('work', i + 1, len * 1000);
        if (i < plan.steps!.length - 1 && plan.restSec) push('rest', i + 1, plan.restSec * 1000);
      });
      break;
    case 'sets': {
      const marks = run.marks.map((m) => activeMsAt(run, m)).sort((a, b) => a - b);
      for (let s = 1; s <= plan.sets!; s++) {
        const mark = marks[s - 1];
        if (mark === undefined) {
          push('work', s, null);
          break;
        }
        push('work', s, Math.max(0, mark - t));
        if (s < plan.sets! && plan.restSec) push('rest', s, plan.restSec * 1000);
      }
      break;
    }
  }
  return out;
}

export function totalRounds(plan: TimerPlan): number | null {
  const p = normalizePlan(plan);
  if (p.mode === 'sequence') return p.steps!.length;
  return p.mode === 'intervals' ? p.rounds! : p.mode === 'sets' ? p.sets! : p.mode === 'countdown' ? 1 : null;
}

/** Fixed total length of a plan in seconds (null when it depends on the user: stopwatch, sets). */
export function planLengthSec(plan: TimerPlan): number | null {
  const p = normalizePlan(plan);
  if (p.mode === 'countdown') return p.prepSec! + p.durationSec!;
  if (p.mode === 'intervals') return p.prepSec! + p.rounds! * p.workSec! + (p.rounds! - 1) * p.restSec!;
  if (p.mode === 'sequence') return p.prepSec! + p.steps!.reduce((a, b) => a + b, 0) + (p.steps!.length - 1) * p.restSec!;
  return null;
}

/** The timer's state at wall-clock time `now`. */
export function timerState(run: TimerRun, now: number): TimerState {
  const t = run.stoppedAt !== undefined ? Math.min(now, run.stoppedAt) : now;
  const elapsedMs = activeMsAt(run, t);
  const bs = blocks(run);
  const total = totalRounds(run.plan);
  const workMs = bs
    .filter((b) => b.phase === 'work')
    .reduce((sum, b) => sum + Math.max(0, Math.min(elapsedMs, b.end ?? elapsedMs) - b.start), 0);
  const current = bs.find((b) => elapsedMs >= b.start && (b.end === null || elapsedMs < b.end));
  const finishedByPlan = !current;
  if (finishedByPlan || run.stoppedAt !== undefined) {
    const last = bs[bs.length - 1];
    return {
      phase: 'done',
      paused: false,
      round: last?.round ?? 0,
      totalRounds: total,
      elapsedMs,
      workMs,
      remainingMs: 0,
      blockElapsedMs: 0,
    };
  }
  return {
    phase: current.phase,
    paused: isPaused(run),
    round: current.round,
    totalRounds: total,
    elapsedMs,
    workMs,
    remainingMs: current.end === null ? null : current.end - elapsedMs,
    blockElapsedMs: elapsedMs - current.start,
  };
}

/** Wall-clock time when the plan ends by itself, if it has a fixed end and is running (for a scheduled alert). */
export function endsAt(run: TimerRun, now: number): number | null {
  const len = planLengthSec(run.plan);
  if (len === null || isPaused(run) || run.stoppedAt !== undefined) return null;
  const left = len * 1000 - activeMsAt(run, now);
  return left > 0 ? now + left : null;
}

// ------------------------------------------------------------------ actions (return a new run)

export function startRun(plan: TimerPlan, now: number): TimerRun {
  return { plan: normalizePlan(plan), startedAt: now, pauses: [], marks: [] };
}

export function pauseRun(run: TimerRun, now: number): TimerRun {
  if (isPaused(run) || run.stoppedAt !== undefined) return run;
  return { ...run, pauses: [...run.pauses, { at: Math.max(now, run.startedAt) }] };
}

export function resumeRun(run: TimerRun, now: number): TimerRun {
  if (!isPaused(run)) return run;
  const pauses = run.pauses.slice();
  const last = pauses[pauses.length - 1];
  pauses[pauses.length - 1] = { at: last.at, resumedAt: Math.max(now, last.at) };
  return { ...run, pauses };
}

/** sets mode: the current set is done (only while a set is being worked). */
export function markSet(run: TimerRun, now: number): TimerRun {
  const s = timerState(run, now);
  if (run.plan.mode !== 'sets' || s.phase !== 'work' || s.paused) return run;
  return { ...run, marks: [...run.marks, now] };
}

/** Skips the rest of a rest (or get-ready) block; earlier sets and blocks keep their times. */
export function skipBlock(run: TimerRun, now: number): TimerRun {
  const s = timerState(run, now);
  if ((s.phase !== 'rest' && s.phase !== 'prep') || s.remainingMs === null || s.paused) return run;
  return { ...run, skips: [...(run.skips ?? []), { at: now, ms: s.remainingMs }] };
}

export function stopRun(run: TimerRun, now: number): TimerRun {
  if (run.stoppedAt !== undefined) return run;
  const r = isPaused(run) ? resumeRun(run, now) : run;
  return { ...r, stoppedAt: now };
}

// ------------------------------------------------------------------ cues (sound / vibration / speech)

export type Cue = { at: number; kind: 'work' | 'rest' | 'done' | 'countdown'; round: number; secondsLeft?: number };

/**
 * Cues that fall in the active-time window (fromMs, toMs]: a cue when each block starts, a short countdown in the
 * last 3 seconds of fixed blocks, and "done" when the plan ends. Called on each tick with the previous and current
 * active time, so a cue is never played twice and missed cues (screen off) are not replayed all at once:
 * callers pass at most the last 1.5 s as the window.
 */
export function cuesBetween(run: TimerRun, fromMs: number, toMs: number): Cue[] {
  if (toMs <= fromMs) return [];
  const bs = blocks(run);
  const out: Cue[] = [];
  const inWin = (x: number) => x > fromMs && x <= toMs;
  for (const b of bs) {
    if (b.phase !== 'prep' && inWin(b.start)) out.push({ at: b.start, kind: b.phase, round: b.round });
    if (b.end !== null)
      for (const s of [3, 2, 1]) {
        const x = b.end - s * 1000;
        if (x > b.start && inWin(x)) out.push({ at: x, kind: 'countdown', round: b.round, secondsLeft: s });
      }
  }
  const last = bs[bs.length - 1];
  if (last && last.end !== null && inWin(last.end)) out.push({ at: last.end, kind: 'done', round: last.round });
  return out.sort((a, b) => a.at - b.at);
}

// ------------------------------------------------------------------ presets

export interface TimerPreset {
  id: string;
  /** i18n key under timer.presets */
  key: string;
  category: 'walking' | 'running' | 'cycling' | 'hiit' | 'strength' | 'other';
  plan: TimerPlan;
}

export const TIMER_PRESETS: TimerPreset[] = [
  { id: 'walk-30', key: 'walk30', category: 'walking', plan: { mode: 'countdown', prepSec: 5, durationSec: 30 * 60 } },
  {
    id: 'brisk-walk-intervals',
    key: 'briskWalk',
    category: 'walking',
    plan: { mode: 'intervals', prepSec: 5, workSec: 180, restSec: 120, rounds: 6 },
  },
  {
    id: 'run-walk-1-1',
    key: 'runWalk',
    category: 'running',
    plan: { mode: 'intervals', prepSec: 10, workSec: 60, restSec: 60, rounds: 10 },
  },
  { id: 'run-20', key: 'run20', category: 'running', plan: { mode: 'countdown', prepSec: 5, durationSec: 20 * 60 } },
  {
    id: 'cycle-intervals',
    key: 'cycleIntervals',
    category: 'cycling',
    plan: { mode: 'intervals', prepSec: 10, workSec: 120, restSec: 60, rounds: 8 },
  },
  { id: 'hiit-20-10', key: 'hiit2010', category: 'hiit', plan: { mode: 'intervals', prepSec: 10, workSec: 20, restSec: 10, rounds: 8 } },
  { id: 'hiit-40-20', key: 'hiit4020', category: 'hiit', plan: { mode: 'intervals', prepSec: 10, workSec: 40, restSec: 20, rounds: 10 } },
  { id: 'sets-5x-90', key: 'sets5', category: 'strength', plan: { mode: 'sets', prepSec: 0, sets: 5, restSec: 90 } },
  { id: 'stopwatch', key: 'stopwatch', category: 'other', plan: { mode: 'stopwatch', prepSec: 0 } },
];
