/**
 * Stress, without made-up numbers (December 2026).
 *
 * Measured: a device-provided stress level (0-100) stored on healthDaily as stressMeasured with stressSource. Health
 * Connect and Apple Health have no stress record type today, so this appears only when a connected source writes it.
 *
 * Estimated: from the person's own heart rate variability (HRV, RMSSD from the watch) compared with their usual over
 * the previous 14 days (at least 5 days needed), nudged by resting heart rate against its usual. Lower HRV and a
 * higher resting rate than usual push the score up. It is always labelled "Estimated", is not a medical measure, and
 * is never produced for a day without an HRV reading.
 */
export interface StressDay {
  date: string;
  hrvMs?: number;
  restingHr?: number;
  stressMeasured?: number;
  stressSource?: string;
}

export type StressLevel = 'low' | 'moderate' | 'high';
export interface StressPoint {
  date: string;
  score: number;
  level: StressLevel;
  kind: 'measured' | 'estimated';
  source?: string;
}

export const STRESS_BASELINE_DAYS = 14;
export const STRESS_MIN_DAYS = 5;

const median = (vs: number[]) => {
  const a = [...vs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export const stressLevel = (score: number): StressLevel => (score < 35 ? 'low' : score <= 65 ? 'moderate' : 'high');

/** Estimated score for `day` from earlier days (any order); null without HRV or with too little history. */
export function estimateStress(day: StressDay, earlier: StressDay[]): number | null {
  if (!(day.hrvMs && day.hrvMs > 0)) return null;
  const prior = earlier
    .filter((d) => d.date < day.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, STRESS_BASELINE_DAYS);
  const hrvs = prior.map((d) => d.hrvMs).filter((v): v is number => !!v && v > 0);
  if (hrvs.length < STRESS_MIN_DAYS) return null;
  const ratio = day.hrvMs / median(hrvs);
  // HRV 25 % below usual adds 50 points; 25 % above takes 50 off.
  let score = 50 - (ratio - 1) * 200;
  const rests = prior.map((d) => d.restingHr).filter((v): v is number => !!v && v > 0);
  if (day.restingHr && rests.length >= STRESS_MIN_DAYS) score += Math.max(-15, Math.min(15, (day.restingHr - median(rests)) * 2));
  return clamp(score);
}

/** One point per day that has real data: measured when the device gave a level, else estimated from HRV. */
export function stressSeries(days: StressDay[]): StressPoint[] {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const out: StressPoint[] = [];
  for (const d of sorted) {
    if (typeof d.stressMeasured === 'number' && d.stressMeasured >= 0 && d.stressMeasured <= 100) {
      const score = Math.round(d.stressMeasured);
      out.push({ date: d.date, score, level: stressLevel(score), kind: 'measured', source: d.stressSource });
      continue;
    }
    const score = estimateStress(d, sorted);
    if (score !== null) out.push({ date: d.date, score, level: stressLevel(score), kind: 'estimated' });
  }
  return out;
}

/** Why there is no stress value yet, so the screen can say what is missing instead of showing a number. */
export function stressMissingReason(days: StressDay[]): 'noHrv' | 'needDays' {
  const withHrv = days.filter((d) => d.hrvMs && d.hrvMs > 0).length;
  return withHrv === 0 ? 'noHrv' : 'needDays';
}

/** Guided breathing patterns (seconds per phase). No health data is used. */
export const BREATH_PATTERNS = {
  calm: { inhale: 4, hold: 0, exhale: 6, holdAfter: 0 },
  box: { inhale: 4, hold: 4, exhale: 4, holdAfter: 4 },
  relax478: { inhale: 4, hold: 7, exhale: 8, holdAfter: 0 },
} as const;
export type BreathPatternId = keyof typeof BREATH_PATTERNS;
export type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'holdAfter';

/** Phase and seconds left in it at `elapsedSec` into a session. */
export function breathPhaseAt(pattern: BreathPatternId, elapsedSec: number): { phase: BreathPhase; left: number; cycle: number } {
  const p = BREATH_PATTERNS[pattern];
  const phases = (['inhale', 'hold', 'exhale', 'holdAfter'] as const).filter((k) => p[k] > 0);
  const cycleLen = phases.reduce((a, k) => a + p[k], 0);
  const cycle = Math.floor(elapsedSec / cycleLen);
  let t = elapsedSec - cycle * cycleLen;
  for (const k of phases) {
    if (t < p[k]) return { phase: k, left: Math.ceil(p[k] - t), cycle };
    t -= p[k];
  }
  return { phase: phases[0], left: p[phases[0]], cycle: cycle + 1 };
}
