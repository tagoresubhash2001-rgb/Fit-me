/**
 * Heart rate zones for display only (never a diagnosis). Maximum heart rate is estimated with the Tanaka formula
 * (208 - 0.7 x age), which is labelled "Estimated" in the app. Zones are the common 50-60 / 60-70 / 70-80 / 80-90 /
 * 90-100 % bands.
 */
export const ZONE_BANDS = [0.5, 0.6, 0.7, 0.8, 0.9, 1] as const;

export function estimatedMaxHr(age: number | null | undefined): number | null {
  if (!age || age < 13 || age > 100) return null;
  return Math.round(208 - 0.7 * age);
}

export interface HrZone {
  zone: 1 | 2 | 3 | 4 | 5;
  min: number;
  max: number;
}

export function hrZones(maxHr: number | null): HrZone[] {
  if (!maxHr) return [];
  return [1, 2, 3, 4, 5].map((z) => ({
    zone: z as HrZone['zone'],
    min: Math.round(maxHr * ZONE_BANDS[z - 1]),
    max: Math.round(maxHr * ZONE_BANDS[z]) - (z === 5 ? 0 : 1),
  }));
}

/** Which zone a heart rate falls in (0 = below zone 1). */
export function zoneOf(bpm: number, zones: HrZone[]): number {
  for (const z of zones) if (bpm >= z.min && bpm <= z.max) return z.zone;
  return zones.length && bpm > zones[zones.length - 1].max ? 5 : 0;
}

/**
 * HRV compared with the person's own recent baseline (median of earlier days). Not a stress score and not a
 * diagnosis: the app only says "lower / about usual / higher than your usual" and offers a breathing exercise.
 * Needs at least 5 earlier days.
 */
export function hrvVsBaseline(latest: number | undefined, earlier: number[]): 'lower' | 'usual' | 'higher' | null {
  const vals = earlier.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (!latest || vals.length < 5) return null;
  const mid = vals.length >> 1;
  const median = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
  if (latest < median * 0.85) return 'lower';
  if (latest > median * 1.15) return 'higher';
  return 'usual';
}


/** One day of heart rate data as the health sync stores it (healthDaily). */
export interface HeartDay {
  date: string;
  heartRateAvg?: number;
  heartRateMin?: number;
  heartRateMax?: number;
  restingHr?: number;
  latestHr?: number;
  /** When the latest reading was measured (ms since epoch). */
  latestHrAt?: number;
  latestHrSource?: string;
  deviceName?: string;
}

/** The newest single heart rate reading across days, with its time; null when the device sent none. */
export function latestReading(days: HeartDay[]): { bpm: number; at: number; source?: string } | null {
  let best: HeartDay | null = null;
  for (const d of days) if (d.latestHr && d.latestHrAt && (!best || d.latestHrAt > best.latestHrAt!)) best = d;
  return best ? { bpm: best.latestHr!, at: best.latestHrAt!, source: best.latestHrSource ?? best.deviceName } : null;
}

/** Which daily value a heart rate chart shows: the daily average when the device gives one, else resting. */
export function heartSeriesKey(days: HeartDay[]): 'heartRateAvg' | 'restingHr' | null {
  if (days.some((d) => d.heartRateAvg)) return 'heartRateAvg';
  if (days.some((d) => d.restingHr)) return 'restingHr';
  return null;
}

/**
 * How current a reading is. FitMe never says "live": Health Connect and Apple Health hand over what the watch's app
 * saved earlier, so the newest value is "latest recorded" for a day and "historical" after that.
 */
export type ReadingState = 'latest' | 'historical' | 'unavailable';
export function readingState(at: number | null | undefined, now: number): ReadingState {
  if (!at) return 'unavailable';
  return now - at <= 24 * 3600_000 ? 'latest' : 'historical';
}
