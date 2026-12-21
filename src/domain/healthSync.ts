import { localDate, localMinutes } from './dates';

/** Pure helpers that turn Apple Health / Health Connect samples into FitMe daily records (unit tested). */

export interface DaySample {
  startDate: string;
  endDate: string;
  value: number;
  sourceName?: string;
}

/** Daily totals keyed by the user's local date. Buckets from the platform start at local midnight. */
export function byLocalDay(samples: DaySample[], tz: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of samples) {
    if (!Number.isFinite(s.value)) continue;
    const d = localDate(new Date(s.startDate).getTime(), tz);
    out.set(d, (out.get(d) ?? 0) + s.value);
  }
  return out;
}

export interface SleepNight {
  date: string;
  startMinutes: number;
  endMinutes: number;
  durationMin: number;
  source?: string;
  /** The night itself (ms), to pick the stages that belong to it. */
  startAt?: number;
  endAt?: number;
}

/**
 * Sleep segments -> one night per wake-up date. Segments closer than 90 minutes join one session; awake and
 * in-bed time are not counted as sleep. Overlapping segments from two sources are merged, not double counted.
 */
export function sleepNights(segments: Array<DaySample & { state?: string }>, tz: string): SleepNight[] {
  const asleep = segments
    .filter((s) => !s.state || !['awake', 'inBed'].includes(s.state))
    .map((s) => ({ start: new Date(s.startDate).getTime(), end: new Date(s.endDate).getTime(), source: s.sourceName }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);
  const sessions: Array<{ start: number; end: number; asleepMs: number; source?: string; cursor: number }> = [];
  for (const s of asleep) {
    const last = sessions[sessions.length - 1];
    if (last && s.start - last.end <= 90 * 60000) {
      const from = Math.max(s.start, last.cursor);
      if (s.end > from) last.asleepMs += s.end - from;
      last.end = Math.max(last.end, s.end);
      last.cursor = Math.max(last.cursor, s.end);
    } else sessions.push({ start: s.start, end: s.end, asleepMs: s.end - s.start, source: s.source, cursor: s.end });
  }
  const nights = new Map<string, SleepNight>();
  for (const s of sessions) {
    const durationMin = Math.round(s.asleepMs / 60000);
    if (durationMin < 60) continue; // naps below an hour are not a night's sleep
    const date = localDate(s.end, tz);
    const prev = nights.get(date);
    if (prev && prev.durationMin >= durationMin) continue;
    nights.set(date, { date, startMinutes: localMinutes(s.start, tz), endMinutes: localMinutes(s.end, tz), durationMin: Math.min(durationMin, 24 * 60), source: s.source, startAt: s.start, endAt: s.end });
  }
  return [...nights.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Stable record id from a platform id (HealthKit UUID / Health Connect metadata id) or the start time. */
export function deviceRecordId(prefix: string, platformId: string | undefined, startDate: string): string {
  const raw = platformId || startDate;
  return `device-${prefix}-${raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80)}`;
}

/** Human workout name from a platform workout type ("traditionalStrengthTraining" -> "Traditional strength training"). */
export function workoutName(type: string): string {
  const words = type
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Workout';
}

/** The app's own activity kinds, for walks, runs and rides recorded by a watch. */
export function workoutActivity(type: string): 'walk' | 'run' | 'ride' | undefined {
  if (/run/i.test(type)) return 'run';
  if (/walk|hik/i.test(type)) return 'walk';
  return /cycl|bik/i.test(type) ? 'ride' : undefined;
}

/**
 * Minutes in each sleep stage (deep, light, rem, awake) for one night: the segments inside that night, from one source
 * only, so a phone and a watch recording the same night are not added together.
 */
export function sleepStageMinutes(segments: Array<{ startDate: string; endDate: string; state?: string; sourceName?: string }>, night: SleepNight, tz: string): Record<string, number> {
  const out: Record<string, number> = {};
  const staged = segments.filter((s) => {
    if (!s.state || !['deep', 'light', 'rem', 'awake'].includes(s.state)) return false;
    const end = new Date(s.endDate).getTime();
    return night.startAt && night.endAt ? new Date(s.startDate).getTime() >= night.startAt - 60_000 && end <= night.endAt + 60_000 : localDate(end + 6 * 3600_000, tz) === night.date;
  });
  const minutesBy = new Map<string, number>();
  for (const s of staged) minutesBy.set(s.sourceName ?? '', (minutesBy.get(s.sourceName ?? '') ?? 0) + Date.parse(s.endDate) - Date.parse(s.startDate));
  const best = [...minutesBy.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const s of staged) {
    if ((s.sourceName ?? '') !== best) continue;
    const end = new Date(s.endDate).getTime();
    const min = Math.round((end - new Date(s.startDate).getTime()) / 60000);
    if (min > 0) out[`sleep_${s.state}`] = (out[`sleep_${s.state}`] ?? 0) + min;
  }
  return out;
}

/** Hourly totals per local day (24 numbers, index = local hour). Used for the "today by hour" step chart. */
export function hourlyByLocalDay(samples: DaySample[], tz: string): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const s of samples) {
    if (!Number.isFinite(s.value) || s.value <= 0) continue;
    const at = new Date(s.startDate).getTime();
    const d = localDate(at, tz);
    const h = Math.min(23, Math.floor(localMinutes(at, tz) / 60));
    if (!out.has(d)) out.set(d, new Array<number>(24).fill(0));
    out.get(d)![h] += Math.round(s.value);
  }
  return out;
}

/** One entry of the sync history kept with the connection (newest first, at most 10). */
export interface SyncEntry {
  at: number;
  ok: boolean;
  days?: number;
  /** Records skipped (slow or offline) and left for the automatic retry. */
  pending?: number;
  error?: string;
}
export function pushHistory(prev: SyncEntry[] | undefined, e: SyncEntry, max = 10): SyncEntry[] {
  return [e, ...(prev ?? [])].slice(0, max);
}

export interface SourcedSample extends DaySample {
  sourceId?: string;
}

/** Average of single measurements per local day (HRV, SpO2, breathing rate): neither platform averages these itself. */
export function averageByDay(samples: DaySample[], tz: string, valid: { min: number; max: number }): Map<string, number> {
  const acc = new Map<string, { sum: number; n: number }>();
  for (const s of samples) {
    if (!Number.isFinite(s.value) || s.value < valid.min || s.value > valid.max) continue;
    const d = localDate(new Date(s.startDate).getTime(), tz);
    const a = acc.get(d) ?? { sum: 0, n: 0 };
    a.sum += s.value;
    a.n++;
    acc.set(d, a);
  }
  return new Map([...acc].map(([d, a]) => [d, a.sum / a.n]));
}

/**
 * Daily total read from single records, using only the source with the largest total that day. Adding a watch and a
 * phone that both counted the same activity would double it.
 */
export function totalFromOneSource(samples: SourcedSample[], tz: string): Map<string, number> {
  const bySource = new Map<string, SourcedSample[]>();
  for (const s of samples) {
    const k = s.sourceId ?? s.sourceName ?? '';
    bySource.set(k, [...(bySource.get(k) ?? []), s]);
  }
  const out = new Map<string, number>();
  for (const list of bySource.values()) for (const [d, v] of byLocalDay(list, tz)) if (v > (out.get(d) ?? 0)) out.set(d, v);
  return out;
}

export interface SleepSegment extends DaySample {
  state?: string;
}
type RawSleep = DaySample & { sleepState?: string; stages?: Array<{ startDate: string; endDate: string; stage: string }> };

/**
 * One list of sleep segments from both platforms: Apple Health sends each stage as its own sample (`sleepState`),
 * Health Connect sends one session with its stages inside (`stages`).
 */
export function sleepSegments(samples: RawSleep[]): SleepSegment[] {
  return samples.flatMap((s): SleepSegment[] =>
    s.stages?.length
      ? s.stages.map((x) => ({ startDate: x.startDate, endDate: x.endDate, value: 0, sourceName: s.sourceName, state: x.stage }))
      : [{ startDate: s.startDate, endDate: s.endDate, value: s.value, sourceName: s.sourceName, state: s.sleepState }],
  );
}

export interface HourHeart {
  hour: number;
  avg: number;
  min: number;
  max: number;
}
const believableHr = (v: unknown): v is number => typeof v === 'number' && v >= 25 && v <= 250;

/** Heart rate by local hour, only for hours that have readings (a gap stays a gap). */
export function hourlyHeart(buckets: Array<{ startDate: string; value?: number; values?: Record<string, number> }>, tz: string): Map<string, HourHeart[]> {
  const out = new Map<string, HourHeart[]>();
  for (const b of buckets) {
    const avg = b.values?.average ?? b.value;
    if (!believableHr(avg)) continue;
    const at = new Date(b.startDate).getTime();
    const d = localDate(at, tz);
    const h = { hour: Math.min(23, Math.floor(localMinutes(at, tz) / 60)), avg: Math.round(avg), min: Math.round(b.values?.min ?? avg), max: Math.round(b.values?.max ?? avg) };
    out.set(d, [...(out.get(d) ?? []), h]);
  }
  return out;
}

/** The newest believable reading of a list, whatever order the platform returned it in. */
export function newestHeart<T extends DaySample>(samples: T[]): T | null {
  return samples.filter((s) => believableHr(s.value)).reduce<T | null>((a, b) => (!a || Date.parse(b.startDate) > Date.parse(a.startDate) ? b : a), null);
}

/** Companion apps that write to Health Connect, by package name (from their Google Play listings). */
const APP_NAMES: Record<string, string> = {
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.huami.watch.hmwatchmanager': 'Zepp',
  'com.xiaomi.hm.health': 'Zepp Life',
  'com.xiaomi.wearable': 'Mi Fitness',
  'com.mi.health': 'Mi Fitness',
  'com.heytap.health.international': 'OHealth',
  'com.whoop.android': 'WHOOP',
  'com.ouraring.oura': 'Oura',
  'com.withings.wiscale2': 'Withings',
  'com.strava': 'Strava',
  'com.google.android.apps.healthdata': 'Health Connect',
  'com.google.android.healthconnect.controller': 'Health Connect',
  android: 'Health Connect',
};
/** A name people know for where a value came from: the watch's own name, else the app that wrote it. */
export function sourceLabel(s: { sourceId?: string; sourceName?: string }): string | undefined {
  const name = s.sourceName && s.sourceName !== s.sourceId ? s.sourceName : (APP_NAMES[s.sourceId ?? ''] ?? s.sourceName ?? s.sourceId);
  return name ? String(APP_NAMES[name] ?? name).slice(0, 40) : undefined;
}

/** What each app or watch really sent, collected during a sync: the proof that a connection works. */
export interface SourceSeen {
  /** App that wrote the data (package name or Apple bundle id). */
  app: string;
  name: string;
  types: string[];
  lastAt: number;
}
export function collectSources(prev: SourceSeen[] | undefined, type: string, samples: SourcedSample[]): SourceSeen[] {
  const map = new Map((prev ?? []).map((s) => [`${s.app}|${s.name}`, { ...s, types: [...s.types] }]));
  for (const s of samples) {
    const name = sourceLabel(s);
    const at = Date.parse(s.endDate || s.startDate);
    if (!name || !Number.isFinite(at)) continue;
    const app = String(s.sourceId ?? name).slice(0, 80);
    const k = `${app}|${name}`;
    const x = map.get(k) ?? { app, name, types: [], lastAt: 0 };
    if (!x.types.includes(type)) x.types.push(type);
    x.lastAt = Math.max(x.lastAt, at);
    map.set(k, x);
  }
  return [...map.values()].sort((a, b) => b.lastAt - a.lastAt).slice(0, 12);
}

/** A pair a cuff can really give; anything else is a broken record and is left out. */
export const validBloodPressure = (sys?: number, dia?: number): boolean => !!sys && !!dia && sys >= 50 && sys <= 280 && dia >= 30 && dia <= 200 && sys > dia;
