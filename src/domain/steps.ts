/**
 * One step count per day, never summed across sources (a watch and the phone count the same walk). The single
 * highest-priority source wins: the health platform (Apple Health / Health Connect already merges phone and watch),
 * then a cloud wearable, then this phone's own counter, then a manual entry. Ties within a source take the larger.
 */
export interface StepRow {
  id: string;
  date: string;
  steps: number;
  source?: string;
  deviceName?: string;
}

export type StepSource = 'health' | 'cloud' | 'phone' | 'manual';

export function stepSourceOf(row: Pick<StepRow, 'id' | 'source'>): StepSource {
  if (row.id.startsWith('device-')) return 'health';
  if (row.id.startsWith('cloud-')) return 'cloud';
  if (row.id.startsWith('phone-')) return 'phone';
  return 'manual';
}

const PRIORITY: StepSource[] = ['health', 'cloud', 'phone', 'manual'];

export function pickDaily(rows: StepRow[], date: string): { steps: number; source: StepSource | null; row: StepRow | null } {
  let best: StepRow | null = null;
  let bestRank = Infinity;
  for (const r of rows) {
    if (r.date !== date || !(r.steps > 0)) continue;
    const rank = PRIORITY.indexOf(stepSourceOf(r));
    if (rank < bestRank || (rank === bestRank && best && r.steps > best.steps)) {
      best = r;
      bestRank = rank;
    }
  }
  return { steps: best?.steps ?? 0, source: best ? stepSourceOf(best) : null, row: best };
}

/** Walking stride from height (0.415 x height, a standard estimate); 0.762 m when height is unknown. */
export function strideMeters(heightCm?: number | null): number {
  return heightCm && heightCm > 80 && heightCm < 250 ? (heightCm * 0.415) / 100 : 0.762;
}

/** Distance (km) and walking energy (kcal, about 0.5 kcal per kg per 1,000 steps) for a step count. */
export function stepStats(steps: number, heightCm?: number | null, weightKg?: number | null) {
  const km = (steps * strideMeters(heightCm)) / 1000;
  const kcal = Math.round(steps * 0.0005 * (weightKg && weightKg > 20 ? weightKg : 70));
  return { km: Math.round(km * 100) / 100, kcal };
}

/** The deduplicated count for each date (see pickDaily): one source per day, never a sum across sources. */
export function dailySteps(rows: StepRow[], dates: string[]): Array<{ date: string; steps: number; source: StepSource | null }> {
  return dates.map((date) => {
    const p = pickDaily(rows, date);
    return { date, steps: p.steps, source: p.source };
  });
}

export interface StepSummary {
  total: number;
  /** Average over days that have a count (days with no data are not counted as zero). */
  average: number;
  best: { date: string; steps: number } | null;
  daysWithData: number;
  goalDays: number;
  /** Consecutive days meeting the goal, ending today (or yesterday when today is not yet met). */
  goalStreak: number;
}

export function stepSummary(days: Array<{ date: string; steps: number }>, goal: number): StepSummary {
  const withData = days.filter((d) => d.steps > 0);
  const total = withData.reduce((a, d) => a + d.steps, 0);
  const best = withData.reduce<{ date: string; steps: number } | null>((b, d) => (!b || d.steps > b.steps ? { date: d.date, steps: d.steps } : b), null);
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let i = sorted.length - 1;
  if (i >= 0 && sorted[i].steps < goal) i--; // today is still in progress
  let goalStreak = 0;
  for (; i >= 0 && goal > 0 && sorted[i].steps >= goal; i--) goalStreak++;
  return {
    total,
    average: withData.length ? Math.round(total / withData.length) : 0,
    best,
    daysWithData: withData.length,
    goalDays: goal > 0 ? withData.filter((d) => d.steps >= goal).length : 0,
    goalStreak,
  };
}

/** The busiest hour of a 24-hour series, or null when there are no steps. */
export function peakHour(hourly: number[] | undefined): number | null {
  if (!hourly?.length) return null;
  let best = -1;
  let at: number | null = null;
  hourly.forEach((v, h) => {
    if (v > best && v > 0) {
      best = v;
      at = h;
    }
  });
  return at;
}
