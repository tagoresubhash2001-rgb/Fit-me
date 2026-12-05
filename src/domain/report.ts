/**
 * Weekly, monthly and yearly reports (PRD module 13). Pure: takes the user's records for a period and returns the
 * numbers and series the report shows. Every value comes from the user's own logs; a missing value stays null and
 * the report says "no data" (never an invented number).
 */
import { addDays, dateRange } from './dates';
import { currentStreak } from './progress';

export type ReportKind = 'week' | 'month' | 'year';

export interface ReportInput {
  from: string;
  to: string;
  kind: ReportKind;
  targets: { calories: number; proteinG: number; carbsG: number; fatG: number; waterMl: number; steps: number };
  food: Array<{ date: string; nutrients: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number } }>;
  water: Array<{ date: string; ml: number }>;
  steps: Array<{ date: string; steps: number }>;
  sleep: Array<{ date: string; durationMin: number }>;
  weight: Array<{ date: string; kg: number }>;
  workouts: Array<{ date: string; durationMin: number; caloriesEst: number }>;
  heart: Array<{ date: string; heartRateAvg?: number; restingHr?: number }>;
}

export interface SeriesPoint {
  label: string;
  value: number | null;
}

export interface Report {
  kind: ReportKind;
  from: string;
  to: string;
  days: number;
  loggedDays: number;
  calories: { avg: number | null; target: number; daysOnTarget: number; series: SeriesPoint[] };
  macros: { proteinG: number | null; carbsG: number | null; fatG: number | null; fiberG: number | null; target: { proteinG: number; carbsG: number; fatG: number } };
  water: { avgMl: number | null; targetMl: number; daysOnTarget: number; series: SeriesPoint[] };
  steps: { avg: number | null; total: number; target: number; series: SeriesPoint[] };
  sleep: { avgMin: number | null; series: SeriesPoint[] };
  heart: { avg: number | null; resting: number | null };
  weight: { start: number | null; end: number | null; change: number | null; series: SeriesPoint[] };
  workouts: { count: number; minutes: number; calories: number };
  streak: number;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sumBy = <T>(rows: T[], key: (r: T) => string, val: (r: T) => number) => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + val(r));
  return m;
};

/** Buckets: days for a week or month, months for a year. Label is the bucket's first date (yyyy-mm-dd or yyyy-mm). */
function buckets(from: string, to: string, kind: ReportKind): Array<{ label: string; dates: string[] }> {
  const days = dateRange(from, to);
  if (kind !== 'year') return days.map((d) => ({ label: d, dates: [d] }));
  const m = new Map<string, string[]>();
  for (const d of days) m.set(d.slice(0, 7), [...(m.get(d.slice(0, 7)) ?? []), d]);
  return [...m].map(([label, dates]) => ({ label, dates }));
}

/** Average of the per-day values in a bucket, over the days that have a value (null when none). */
function series(b: Array<{ label: string; dates: string[] }>, byDay: Map<string, number>): SeriesPoint[] {
  return b.map(({ label, dates }) => ({ label, value: avg(dates.filter((d) => byDay.has(d)).map((d) => byDay.get(d)!)) }));
}

export function periodFor(kind: ReportKind, endDate: string): { from: string; to: string } {
  if (kind === 'week') return { from: addDays(endDate, -6), to: endDate };
  if (kind === 'month') return { from: addDays(endDate, -29), to: endDate };
  return { from: addDays(endDate, -364), to: endDate };
}

export function buildReport(i: ReportInput): Report {
  const inRange = (d: string) => d >= i.from && d <= i.to;
  const food = i.food.filter((r) => inRange(r.date));
  const b = buckets(i.from, i.to, i.kind);
  const days = dateRange(i.from, i.to).length;

  const kcal = sumBy(food, (r) => r.date, (r) => r.nutrients.calories);
  const foodDays = [...kcal.keys()];
  const per = (k: 'proteinG' | 'carbsG' | 'fatG' | 'fiberG') => avg(foodDays.map((d) => food.filter((r) => r.date === d).reduce((a, r) => a + r.nutrients[k], 0)));
  const water = sumBy(i.water.filter((r) => inRange(r.date)), (r) => r.date, (r) => r.ml);
  const steps = new Map<string, number>();
  for (const s of i.steps.filter((r) => inRange(r.date))) steps.set(s.date, Math.max(steps.get(s.date) ?? 0, s.steps));
  const sleep = new Map<string, number>();
  for (const s of i.sleep.filter((r) => inRange(r.date))) sleep.set(s.date, Math.max(sleep.get(s.date) ?? 0, s.durationMin));
  const weights = i.weight.filter((r) => inRange(r.date)).sort((a, z) => a.date.localeCompare(z.date));
  const weightByDay = new Map(weights.map((w) => [w.date, w.kg]));
  const workouts = i.workouts.filter((r) => inRange(r.date));
  const heart = i.heart.filter((r) => inRange(r.date));
  const logged = new Set([...foodDays, ...water.keys(), ...workouts.map((w) => w.date), ...weights.map((w) => w.date)]);
  const round = (v: number | null, step = 1) => (v === null ? null : Math.round(v / step) * step);
  const start = weights[0]?.kg ?? null;
  const end = weights.at(-1)?.kg ?? null;

  return {
    kind: i.kind,
    from: i.from,
    to: i.to,
    days,
    loggedDays: logged.size,
    calories: { avg: round(avg([...kcal.values()])), target: i.targets.calories, daysOnTarget: [...kcal.values()].filter((v) => Math.abs(v - i.targets.calories) <= i.targets.calories * 0.1).length, series: series(b, kcal) },
    macros: { proteinG: round(per('proteinG')), carbsG: round(per('carbsG')), fatG: round(per('fatG')), fiberG: round(per('fiberG')), target: { proteinG: i.targets.proteinG, carbsG: i.targets.carbsG, fatG: i.targets.fatG } },
    water: { avgMl: round(avg([...water.values()]), 10), targetMl: i.targets.waterMl, daysOnTarget: [...water.values()].filter((v) => v >= i.targets.waterMl).length, series: series(b, water) },
    steps: { avg: round(avg([...steps.values()])), total: [...steps.values()].reduce((a, v) => a + v, 0), target: i.targets.steps, series: series(b, steps) },
    sleep: { avgMin: round(avg([...sleep.values()])), series: series(b, sleep) },
    heart: { avg: round(avg(heart.flatMap((h) => (h.heartRateAvg ? [h.heartRateAvg] : [])))), resting: round(avg(heart.flatMap((h) => (h.restingHr ? [h.restingHr] : [])))) },
    weight: { start, end, change: start !== null && end !== null ? Math.round((end - start) * 10) / 10 : null, series: series(b, weightByDay) },
    workouts: { count: workouts.length, minutes: Math.round(workouts.reduce((a, w) => a + w.durationMin, 0)), calories: Math.round(workouts.reduce((a, w) => a + w.caloriesEst, 0)) },
    streak: currentStreak(foodDays, i.to),
  };
}
