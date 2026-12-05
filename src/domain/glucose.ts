/**
 * Blood glucose (phase 6). Values are stored in mg/dL; mmol/L is only for display and entry.
 * FitMe never diagnoses and never suggests doses. Targets come from the user's doctor; the general reference shown
 * in the app is information only. Very low and very high readings show urgent-care guidance.
 */
export type GlucoseUnit = 'mgdl' | 'mmol';
export const GLUCOSE_CONTEXTS = ['fasting', 'beforeMeal', 'afterMeal', 'random', 'bedtime'] as const;
export type GlucoseContext = (typeof GLUCOSE_CONTEXTS)[number];

/** mg/dL per mmol/L for glucose (molar mass 180.16 g/mol). */
export const MGDL_PER_MMOL = 18.0182;

export const toMgdl = (v: number, unit: GlucoseUnit) => (unit === 'mmol' ? v * MGDL_PER_MMOL : v);
export const fromMgdl = (mgdl: number, unit: GlucoseUnit) => (unit === 'mmol' ? mgdl / MGDL_PER_MMOL : mgdl);
/** Display value: whole mg/dL, or mmol/L with one decimal. */
export const displayGlucose = (mgdl: number, unit: GlucoseUnit) => (unit === 'mmol' ? Math.round(fromMgdl(mgdl, 'mmol') * 10) / 10 : Math.round(mgdl));

/** Plausible meter range (most meters read 20-600 mg/dL). */
export const MIN_MGDL = 10;
export const MAX_MGDL = 1000;
export const validMgdl = (v: number) => Number.isFinite(v) && v >= MIN_MGDL && v <= MAX_MGDL;

/** Urgent thresholds used only to show "get help" guidance (ADA level 2 hypoglycaemia < 54 mg/dL). */
export const VERY_LOW_MGDL = 54;
export const LOW_MGDL = 70;
export const VERY_HIGH_MGDL = 300;

/** The user's own target range per context, entered from their doctor's advice (mg/dL). */
export type GlucoseTargets = Partial<Record<GlucoseContext, { low: number; high: number }>>;

export type GlucoseBand = 'veryLow' | 'low' | 'inRange' | 'high' | 'veryHigh' | 'noTarget';

/**
 * Where a reading sits. The urgent bands (very low / very high) and "low" (< 70) apply always, because they are
 * safety messages; "in range" and "high" only when the user has entered a target for that context.
 */
export function glucoseBand(mgdl: number, context: GlucoseContext, targets: GlucoseTargets | undefined): GlucoseBand {
  if (mgdl < VERY_LOW_MGDL) return 'veryLow';
  if (mgdl >= VERY_HIGH_MGDL) return 'veryHigh';
  if (mgdl < LOW_MGDL) return 'low';
  const t = targets?.[context];
  if (!t || !(t.low < t.high)) return 'noTarget';
  if (mgdl < t.low) return 'low';
  if (mgdl > t.high) return 'high';
  return 'inRange';
}

export const isUrgent = (b: GlucoseBand) => b === 'veryLow' || b === 'veryHigh';

/** Cleans user-entered targets: whole mg/dL, 40-400, low < high; anything else is dropped. */
export function cleanTargets(t: GlucoseTargets): GlucoseTargets {
  const out: GlucoseTargets = {};
  for (const c of GLUCOSE_CONTEXTS) {
    const r = t[c];
    if (!r) continue;
    const low = Math.round(r.low);
    const high = Math.round(r.high);
    if (low >= 40 && high <= 400 && low < high) out[c] = { low, high };
  }
  return out;
}

export interface GlucoseRow {
  date: string;
  /** Local minutes since midnight of the reading. */
  minutes: number;
  mgdl: number;
  context: GlucoseContext;
}

export interface GlucoseStats {
  count: number;
  average: number | null;
  min: number | null;
  max: number | null;
  /** Share of readings (with a target for their context) inside the target, 0-100; null with no targeted readings. */
  inRangePct: number | null;
  lowCount: number;
  highCount: number;
}

export function glucoseStats(rows: GlucoseRow[], targets: GlucoseTargets | undefined): GlucoseStats {
  if (!rows.length) return { count: 0, average: null, min: null, max: null, inRangePct: null, lowCount: 0, highCount: 0 };
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  let targeted = 0;
  let inRange = 0;
  let lowCount = 0;
  let highCount = 0;
  for (const r of rows) {
    sum += r.mgdl;
    min = Math.min(min, r.mgdl);
    max = Math.max(max, r.mgdl);
    const b = glucoseBand(r.mgdl, r.context, targets);
    if (b === 'low' || b === 'veryLow') lowCount++;
    if (b === 'high' || b === 'veryHigh') highCount++;
    if (targets?.[r.context]) {
      targeted++;
      if (b === 'inRange') inRange++;
    }
  }
  return {
    count: rows.length,
    average: Math.round(sum / rows.length),
    min,
    max,
    inRangePct: targeted ? Math.round((inRange / targeted) * 100) : null,
    lowCount,
    highCount,
  };
}

/** Daily averages for a chart (dates with no reading are left out, never drawn as zero). */
export function dailyAverages(rows: GlucoseRow[]): Array<{ date: string; avg: number }> {
  const by = new Map<string, number[]>();
  for (const r of rows) by.set(r.date, [...(by.get(r.date) ?? []), r.mgdl]);
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, avg: Math.round(v.reduce((a, b) => a + b, 0) / v.length) }));
}

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** CSV export with a header row. Labels are passed in so the file is in the user's language. */
export function glucoseCsv(
  rows: Array<GlucoseRow & { source?: string; notes?: string }>,
  unit: GlucoseUnit,
  labels: { header: string[]; context: (c: GlucoseContext) => string; source: (s: string) => string },
): string {
  const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const lines = [labels.header.map(csvCell).join(',')];
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.minutes - b.minutes))
    lines.push(
      [r.date, time(r.minutes), String(displayGlucose(r.mgdl, unit)), unit === 'mmol' ? 'mmol/L' : 'mg/dL', labels.context(r.context), labels.source(r.source ?? 'manual'), r.notes ?? '']
        .map(csvCell)
        .join(','),
    );
  return lines.join('\n') + '\n';
}

/** Emergency number by country for the urgent message (112 works across the EU and India). */
export function emergencyNumber(country: string | undefined): string {
  switch (country) {
    case 'US':
    case 'CA':
      return '911';
    case 'GB':
      return '999';
    case 'AU':
      return '000';
    default:
      return '112';
  }
}
