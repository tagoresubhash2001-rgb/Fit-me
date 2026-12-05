/**
 * Personal bests from the user's own saved workouts (never invented). Per exercise: heaviest weight, most reps in
 * one set, longest timed set, and the best estimated one-rep max (Epley: weight × (1 + reps / 30)). The one-rep max
 * is an ESTIMATE and is only computed from sets of 1–12 reps, where the formula is reasonable.
 */
export interface PbSet {
  exerciseId: string;
  reps?: number;
  weightKg?: number;
  seconds?: number;
}
export interface PbLog {
  sets?: PbSet[];
  deleted?: boolean;
  status?: string;
}
export interface PersonalBest {
  maxWeightKg?: number;
  maxReps?: number;
  maxSeconds?: number;
  bestE1rmKg?: number;
}
export type PbKind = keyof PersonalBest;

const MAX_E1RM_REPS = 12;
const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 100_000;

/** Estimated one-rep max (Epley), rounded to 0.5 kg; undefined outside 1–12 reps or without a weight. */
export function epley1rm(weightKg?: number, reps?: number): number | undefined {
  if (!valid(weightKg) || !valid(reps) || reps > MAX_E1RM_REPS || !Number.isInteger(reps)) return undefined;
  const e = reps === 1 ? weightKg : weightKg * (1 + reps / 30);
  return Math.round(e * 2) / 2;
}

function addSet(pb: Record<string, PersonalBest>, s: PbSet) {
  if (!s?.exerciseId) return;
  const b = (pb[s.exerciseId] ??= {});
  if (valid(s.weightKg) && s.weightKg > (b.maxWeightKg ?? 0)) b.maxWeightKg = s.weightKg;
  if (valid(s.reps) && s.reps > (b.maxReps ?? 0)) b.maxReps = s.reps;
  if (valid(s.seconds) && s.seconds > (b.maxSeconds ?? 0)) b.maxSeconds = s.seconds;
  const e = epley1rm(s.weightKg, s.reps);
  if (e !== undefined && e > (b.bestE1rmKg ?? 0)) b.bestE1rmKg = e;
}

/** Bests per exercise id from saved workouts (deleted ones are skipped). */
export function personalBests(logs: PbLog[]): Record<string, PersonalBest> {
  const pb: Record<string, PersonalBest> = {};
  for (const l of logs) {
    if (l.deleted || l.status === 'deleted') continue;
    for (const s of l.sets ?? []) addSet(pb, s);
  }
  return pb;
}

/**
 * Records a new session beats. An exercise done for the first time sets no "record" (nothing to beat), so a first
 * workout does not celebrate every exercise.
 */
export function newBests(before: Record<string, PersonalBest>, sessionSets: PbSet[]): Array<{ exerciseId: string; kind: PbKind; value: number }> {
  const after = personalBests([{ sets: sessionSets }]);
  const out: Array<{ exerciseId: string; kind: PbKind; value: number }> = [];
  for (const [id, b] of Object.entries(after)) {
    const old = before[id];
    if (!old) continue;
    for (const kind of ['maxWeightKg', 'bestE1rmKg', 'maxReps', 'maxSeconds'] as PbKind[]) {
      const v = b[kind];
      const o = old[kind];
      if (v !== undefined && o !== undefined && v > o) out.push({ exerciseId: id, kind, value: v });
    }
  }
  return out;
}
