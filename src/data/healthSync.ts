import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { track } from '../lib/track';
import type { HealthDataType } from '@capgo/capacitor-health';
import { db } from '../lib/firebase';
import { singleFlight, withTimeout } from '../lib/capabilities';
import { isNative, platform } from '../lib/platform';
import { prefetchRange, upsertRecordStatus, userTz } from './records';
import { currentUid } from './session';
import { addDays, localDate, localMinutes, startOfLocalDay } from '../domain/dates';
import { validMgdl } from '../domain/glucose';
import {
  averageByDay,
  byLocalDay,
  collectSources,
  deviceRecordId,
  hourlyByLocalDay,
  hourlyHeart,
  newestHeart,
  pushHistory,
  sleepNights,
  sleepSegments,
  sleepStageMinutes,
  sourceLabel,
  totalFromOneSource,
  validBloodPressure,
  workoutActivity,
  workoutName,
  type SourceSeen,
  type SourcedSample,
  type SyncEntry,
} from '../domain/healthSync';

/**
 * Apple Health (iOS, includes Apple Watch) and Health Connect (Android, includes Wear OS, Samsung Health,
 * Fitbit and other apps that write to it). Google Fit is not used: its APIs are deprecated and shutting down.
 * Browsers cannot read watch or health-platform data, so on the web this module reports "unavailable".
 */
const BASE_TYPES: HealthDataType[] = ['steps', 'distance', 'calories', 'totalCalories', 'heartRate', 'restingHeartRate', 'heartRateVariability', 'oxygenSaturation', 'respiratoryRate', 'sleep', 'workouts', 'weight', 'bodyFat', 'bloodGlucose', 'bloodPressure', 'height'];
/** Exercise minutes and sleeping wrist temperature exist only in Apple Health (Health Connect has no such records). */
const IOS_TYPES: HealthDataType[] = ['exerciseTime', 'appleSleepingWristTemperature'];
export const HEALTH_TYPES: HealthDataType[] = platform() === 'ios' ? [...BASE_TYPES, ...IOS_TYPES] : BASE_TYPES;

export type HealthPlatform = 'healthKit' | 'healthConnect';
export const healthAppName = (): HealthPlatform => (platform() === 'ios' ? 'healthKit' : 'healthConnect');

export interface HealthStatus {
  /** web: no health platform; missing: Health Connect not installed / not supported; ready: can connect. */
  availability: 'web' | 'missing' | 'ready';
  reason?: string;
  connected: boolean;
  granted: HealthDataType[];
  denied: HealthDataType[];
  lastSyncAt: number | null;
  lastSyncCounts?: Record<string, number>;
  /** Apps and watches whose data really arrived in the last sync. */
  sources?: SourceSeen[];
  /** Newest first: when each sync ran and whether it worked. */
  history?: SyncEntry[];
}

/** Wrapped in an object: a Capacitor plugin returned from an async function is taken for a promise and never settles. */
async function healthPlugin() {
  const { Health } = await import('@capgo/capacitor-health');
  return { Health };
}

const settingsRef = () => doc(db(), `users/${currentUid()}/settings/devices`);

/** Saved to the local cache at once and sent when online: never waits for the server, so it cannot hang a screen. */
async function saveState(patch: Record<string, unknown>) {
  void setDoc(settingsRef(), { health: { ...patch, app: healthAppName(), updatedAt: serverTimestamp() } }, { merge: true }).catch(() => undefined);
}

export async function healthAvailable(): Promise<boolean> {
  return (await availability()).availability === 'ready';
}

async function availability(): Promise<{ availability: HealthStatus['availability']; reason?: string }> {
  if (!isNative()) return { availability: 'web' };
  try {
    const r = await withTimeout((await healthPlugin()).Health.isAvailable(), 4000, 'health_is_available');
    return r.available ? { availability: 'ready' } : { availability: 'missing', reason: r.reason };
  } catch (e) {
    return { availability: 'missing', reason: String((e as Error)?.message ?? e) };
  }
}

/** Current connection state: stored choice plus what the platform says is granted right now (revocation aware). */
export async function healthStatus(): Promise<HealthStatus> {
  const [a, snap] = await Promise.all([availability(), withTimeout(getDoc(settingsRef()), 5000, 'health_settings').catch(() => null)]);
  const stored = (snap?.get('health') ?? {}) as { connected?: boolean; lastSyncAt?: { toMillis(): number }; lastSyncCounts?: Record<string, number>; history?: SyncEntry[]; sources?: SourceSeen[] };
  let granted: HealthDataType[] = [];
  let denied: HealthDataType[] = [];
  if (a.availability === 'ready' && stored.connected) {
    try {
      const s = await withTimeout((await healthPlugin()).Health.checkAuthorization({ read: HEALTH_TYPES }), 5000, 'health_check_auth');
      granted = s.readAuthorized;
      denied = s.readDenied;
    } catch {
      /* keep empty: shown as "permissions unknown" */
    }
  }
  return {
    ...a,
    // On Android a revoked permission shows up here; iOS never reveals read denials, so trust the stored choice.
    connected: !!stored.connected && (platform() === 'ios' || granted.length > 0),
    granted,
    denied,
    lastSyncAt: stored.lastSyncAt?.toMillis?.() ?? null,
    lastSyncCounts: stored.lastSyncCounts,
    sources: Array.isArray(stored.sources) ? stored.sources : [],
    history: Array.isArray(stored.history) ? stored.history : [],
  };
}

/** The system screens are read and answered by the user (Health Connect shows an introduction the first time). */
const HEALTH_DIALOG_MS = 5 * 60_000;

export async function connectHealth(): Promise<'granted' | 'denied' | 'unavailable'> {
  return singleFlight('connect_health', async () => {
    if (!(await healthAvailable())) {
      track('device_connection_completed', { result: 'unavailable' });
      return 'unavailable';
    }
    track('device_connection_started');
    const res = await withTimeout((await healthPlugin()).Health.requestAuthorization({ read: HEALTH_TYPES }), HEALTH_DIALOG_MS, 'health_request_auth');
    // iOS does not reveal whether reading was allowed, so treat the completed request as connected.
    const ok = platform() === 'ios' || res.readAuthorized.length > 0;
    await saveState({ connected: ok, grantedTypes: res.readAuthorized, connectedAt: serverTimestamp() });
    track('device_connection_completed', { result: ok ? 'granted' : 'denied' });
    return ok ? 'granted' : 'denied';
  });
}

/** Stops syncing. Already synced records stay (the user can delete them); the platform keeps its own permission. */
export async function disconnectHealth(): Promise<void> {
  // A sync still running stops before its next write and never marks the connection as connected again.
  syncEpoch++;
  clearRetry();
  await saveState({ connected: false, disconnectedAt: serverTimestamp() });
}

/** Bumped by disconnectHealth: a sync that started before it stops writing. */
let syncEpoch = 0;
/** Thrown inside runSync when the user disconnected while it was running. */
export class SyncCancelledError extends Error {
  code = 'health/disconnected';
}

/** One automatic retry for records a sync skipped (slow or offline): when back online, or after a minute. */
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryOnline: (() => void) | null = null;
function clearRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  if (retryOnline) window.removeEventListener('online', retryOnline);
  retryTimer = null;
  retryOnline = null;
}
function scheduleRetry(days: number) {
  if (typeof window === 'undefined' || retryTimer) return;
  const go = () => {
    clearRetry();
    void syncHealth(days, { retry: true }).catch(() => undefined);
  };
  retryOnline = go;
  window.addEventListener('online', go, { once: true });
  retryTimer = setTimeout(go, 60_000);
}

/** Opens the platform screen where the user changes FitMe's health permissions. */
export async function openHealthSettings(): Promise<void> {
  const { Health: h } = await healthPlugin();
  if (platform() === 'android') await withTimeout(h.openHealthConnectSettings(), 5000, 'health_open_settings');
  else window.open('x-apple-health://', '_system');
}

export async function isHealthConnected(): Promise<boolean> {
  return (await healthStatus()).connected;
}

/**
 * Reads the last `days` days and stores them with stable ids, so syncing again updates instead of duplicating:
 * healthDaily/{date} (steps, distance, energy, heart rate), stepLogs/device-{date}, sleepLogs/device-sleep-{date},
 * weightLogs and workoutLogs by platform id.
 */
export async function syncHealth(days = 7, opts: { retry?: boolean } = {}): Promise<Record<string, number>> {
  return singleFlight('sync_health', async () => {
    try {
      const counts = await withTimeout(runSync(days), SYNC_TIMEOUT_MS, 'health_sync');
      const pending = counts.pending ?? 0;
      await recordSync({ at: Date.now(), ok: true, days: counts.days ?? 0, ...(pending ? { pending } : {}) });
      // Skipped records are tried once more automatically; a retry does not schedule another.
      if (pending && !opts.retry) scheduleRetry(days);
      return counts;
    } catch (e) {
      if (e instanceof SyncCancelledError) throw e;
      await recordSync({ at: Date.now(), ok: false, error: String((e as { code?: string })?.code ?? 'failed').slice(0, 60) }).catch(() => undefined);
      throw e;
    }
  });
}

async function recordSync(e: SyncEntry) {
  const snap = await withTimeout(getDoc(settingsRef()), 5000, 'health_history').catch(() => null);
  const prev = (snap?.get('health.history') ?? []) as SyncEntry[];
  void setDoc(settingsRef(), { health: { history: pushHistory(Array.isArray(prev) ? prev : [], e) } }, { merge: true }).catch(() => undefined);
}

/** A whole sync never runs longer than this; each platform query also has its own 12 s limit. */
export const SYNC_TIMEOUT_MS = 120_000;

async function runSync(days: number): Promise<Record<string, number>> {
  const { Health: h } = await healthPlugin();
  const tz = userTz();
  const endDate = new Date().toISOString();
  const startDay = addDays(localDate(Date.now(), tz), -(days - 1));
  const startDate = startOfLocalDay(startDay, tz).toISOString();
  const deviceName = healthAppName() === 'healthKit' ? 'Apple Health' : 'Health Connect';
  const counts: Record<string, number> = {};
  const epoch = syncEpoch;
  let queries = 0;
  let failedQueries = 0;
  const safe = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    queries++;
    try {
      return await withTimeout(fn(), 12000, 'health_query');
    } catch {
      failedQueries++;
      return null; // not granted, timed out, or not supported on this device: skip that type
    }
  };
  // Every write goes through here: stops if the user disconnected meanwhile, and counts what was skipped.
  let pending = 0;
  const put = async (...args: Parameters<typeof upsertRecordStatus>) => {
    if (epoch !== syncEpoch) throw new SyncCancelledError('disconnected');
    if ((await upsertRecordStatus(...args)) === 'skipped') pending++;
  };
  const daily = async (dataType: HealthDataType) =>
    byLocalDay((await safe(() => h.queryAggregated({ dataType, startDate, endDate, bucket: 'day', aggregation: 'sum' })))?.samples ?? [], tz);
  const avgByDay = async (dataType: HealthDataType) => {
    const r = (await safe(() => h.queryAggregated({ dataType, startDate, endDate, bucket: 'day', aggregation: 'average' })))?.samples ?? [];
    return new Map(r.filter((x) => Number.isFinite(x.value) && x.value > 0).map((x) => [localDate(new Date(x.startDate).getTime(), tz), x.value]));
  };
  /**
   * Single records of one type for the whole range, one day at a time, newest day first. Health Connect fills a page
   * from the OLDEST record on, so one read over the range would lose the newest days as soon as the limit is reached
   * (a watch writes blood oxygen every minute). Both platforms refuse daily averages for these types.
   */
  let sources: SourceSeen[] = [];
  const perDay = async (dataType: HealthDataType, limit = 1000): Promise<SourcedSample[]> => {
    const out: SourcedSample[] = [];
    let missed = 0;
    for (let i = days - 1; i >= 0; i--) {
      const from = startOfLocalDay(addDays(startDay, i), tz);
      const to = i === days - 1 ? endDate : startOfLocalDay(addDays(startDay, i + 1), tz).toISOString();
      const r = await safe(() => h.readSamples({ dataType, startDate: from.toISOString(), endDate: to, limit, ascending: false }));
      if (r) out.push(...(r.samples as SourcedSample[]));
      // Not allowed or not supported fails for every day: do not ask 30 times.
      else if (++missed >= 2 && !out.length) break;
    }
    sources = collectSources(sources, dataType, out);
    return out;
  };
  const hourStart = startOfLocalDay(addDays(localDate(Date.now(), tz), -1), tz).toISOString();
  const ios = platform() === 'ios';
  const none = Promise.resolve([] as SourcedSample[]);

  const [steps, distance, energy, hrRes, resting, hrvS, spo2S, respS, wristS, exerciseS, totalS, hourlyRes, hourlyHrRes, fatRes, stepSamples] = await Promise.all([
    daily('steps'),
    daily('distance'),
    daily('calories'),
    safe(() => h.queryAggregated({ dataType: 'heartRate', startDate, endDate, bucket: 'day', aggregation: ['average', 'min', 'max'] })),
    avgByDay('restingHeartRate'),
    perDay('heartRateVariability'),
    perDay('oxygenSaturation'),
    perDay('respiratoryRate'),
    ios ? perDay('appleSleepingWristTemperature') : none,
    ios ? perDay('exerciseTime') : none,
    perDay('totalCalories'),
    safe(() => h.queryAggregated({ dataType: 'steps', startDate: hourStart, endDate, bucket: 'hour', aggregation: 'sum' })),
    safe(() => h.queryAggregated({ dataType: 'heartRate', startDate: hourStart, endDate, bucket: 'hour', aggregation: ['average', 'min', 'max'] })),
    safe(() => h.readSamples({ dataType: 'bodyFat', startDate, endDate, limit: 50 })),
    perDay('steps', 500),
  ]);
  // Blood pressure: the newest pair of each day, kept as measured. Height: the newest value, used for BMI only.
  const [bpS, heightS] = await Promise.all([
    perDay('bloodPressure', 200) as Promise<Array<SourcedSample & { systolic?: number; diastolic?: number }>>,
    safe(() => h.readSamples({ dataType: 'height', startDate, endDate, limit: 20, ascending: false })).then((r) => r?.samples ?? []),
  ]);
  const bp = new Map<string, { bpSys: number; bpDia: number; bpAt: number }>();
  for (const x of bpS) {
    const at = Date.parse(x.startDate);
    const d = localDate(at, tz);
    if (validBloodPressure(x.systolic, x.diastolic) && at > (bp.get(d)?.bpAt ?? 0)) bp.set(d, { bpSys: Math.round(x.systolic!), bpDia: Math.round(x.diastolic!), bpAt: at });
  }
  const tall = heightS.find((x) => x.value >= 100 && x.value <= 250);
  const height = tall ? new Map([[localDate(Date.parse(tall.startDate), tz), Math.round(tall.value * 10) / 10]]) : new Map<string, number>();
  const hrv = averageByDay(hrvS, tz, { min: 1, max: 400 });
  // Health Connect reports SpO2 as a percentage, HealthKit as a fraction.
  const spo2 = averageByDay(spo2S.map((x) => ({ ...x, value: x.value <= 1 ? x.value * 100 : x.value })), tz, { min: 50, max: 100 });
  const resp = averageByDay(respS, tz, { min: 4, max: 60 });
  const wristTemp = averageByDay(wristS, tz, { min: 25, max: 45 });
  const exerciseMin = totalFromOneSource(exerciseS, tz);
  const totalEnergy = totalFromOneSource(totalS, tz);

  /**
   * The newest single heart rate reading. The hour it belongs to is found first (from the hourly, else daily, summary)
   * and only that stretch is read: asking for "the newest 1" returns the oldest record of the range on Android.
   */
  const lastBucket = [...(hourlyHrRes?.samples ?? []), ...(hrRes?.samples ?? [])].reduce<{ startDate: string; endDate: string } | null>(
    (best, x) => (!best || Date.parse(x.startDate) > Date.parse(best.startDate) ? x : best),
    null,
  );
  const latestHrSamples = lastBucket ? ((await safe(() => h.readSamples({ dataType: 'heartRate', startDate: lastBucket.startDate, endDate: lastBucket.endDate, limit: 0, ascending: false })))?.samples ?? []) : [];
  sources = collectSources(sources, 'heartRate', latestHrSamples as SourcedSample[]);
  const hourlyHr = hourlyHeart(hourlyHrRes?.samples ?? [], tz);

  const hrByDay = new Map((hrRes?.samples ?? []).map((s) => [localDate(new Date(s.startDate).getTime(), tz), s]));
  // Steps by hour for the last two days (today's chart and yesterday's for comparison).
  const hourly = hourlyByLocalDay(hourlyRes?.samples ?? [], tz);
  const fat = fatRes?.samples ?? [];
  const fatByDay = new Map<string, number>();
  for (const f of fat) {
    const pct = f.value <= 1 ? f.value * 100 : f.value;
    if (pct >= 2 && pct <= 75) fatByDay.set(localDate(new Date(f.startDate).getTime(), tz), Math.round(pct * 10) / 10);
  }

  // Which apps and watches the steps came from (Samsung Health, Wear OS, Fitbit, Apple Watch ...), per day.
  const sourcesByDay = new Map<string, Set<string>>();
  for (const x of stepSamples) {
    const label = sourceLabel(x);
    if (!label) continue;
    const d = localDate(new Date(x.startDate).getTime(), tz);
    if (!sourcesByDay.has(d)) sourcesByDay.set(d, new Set());
    sourcesByDay.get(d)!.add(label);
  }
  const sourcesFor = (d: string) => [...(sourcesByDay.get(d) ?? [])].slice(0, 6);

  // Latest reading: kept on the day it was measured, only when it is a believable heart rate.
  const lastHr = newestHeart(latestHrSamples as SourcedSample[]);
  const lastHrAt = lastHr ? new Date(lastHr.startDate).getTime() : NaN;
  const latest =
    lastHr && Number.isFinite(lastHrAt)
      ? { date: localDate(lastHrAt, tz), latestHr: Math.round(lastHr.value), latestHrAt: lastHrAt, ...(sourceLabel(lastHr) ? { latestHrSource: sourceLabel(lastHr) } : {}) }
      : null;

  const dates = new Set([...(latest ? [latest.date] : []), ...steps.keys(), ...distance.keys(), ...energy.keys(), ...hrByDay.keys(), ...resting.keys(), ...hrv.keys(), ...spo2.keys(), ...resp.keys(), ...wristTemp.keys(), ...exerciseMin.keys(), ...fatByDay.keys(), ...hourly.keys(), ...hourlyHr.keys(), ...bp.keys(), ...height.keys()]);
  // One read per collection for the whole range instead of one per day (null: read each record on its own).
  const lastDay = localDate(Date.now(), tz);
  const [knownDaily, knownSteps] = await Promise.all([prefetchRange('healthDaily', startDay, lastDay), prefetchRange('stepLogs', startDay, lastDay)]);
  const inRange = (d: string) => d >= startDay && d <= lastDay;
  for (const date of dates) {
    const hrs = hrByDay.get(date) as { values?: Record<string, number>; value?: number } | undefined;
    const summary = {
      deviceName,
      sources: sourcesFor(date),
      ...(steps.has(date) ? { steps: Math.round(steps.get(date)!) } : {}),
      ...(distance.has(date) ? { distanceM: Math.round(distance.get(date)!) } : {}),
      ...(energy.has(date) ? { activeKcal: Math.round(energy.get(date)!) } : {}),
      ...(hrs?.values?.average ? { heartRateAvg: Math.round(hrs.values.average), heartRateMin: Math.round(hrs.values.min ?? 0), heartRateMax: Math.round(hrs.values.max ?? 0) } : {}),
      ...(totalEnergy.has(date) ? { totalKcal: Math.round(totalEnergy.get(date)!) } : {}),
      ...(resting.has(date) ? { restingHr: Math.round(resting.get(date)!) } : {}),
      ...(hrv.has(date) ? { hrvMs: Math.round(hrv.get(date)! * 10) / 10 } : {}),
      ...(spo2.has(date) ? { spo2: Math.round(spo2.get(date)! * 10) / 10 } : {}),
      ...(resp.has(date) ? { respRate: Math.round(resp.get(date)! * 10) / 10 } : {}),
      ...(wristTemp.has(date) ? { wristTempC: Math.round(wristTemp.get(date)! * 100) / 100 } : {}),
      ...(exerciseMin.has(date) ? { activeMin: Math.round(exerciseMin.get(date)!) } : {}),
      ...(fatByDay.has(date) ? { bodyFatPct: fatByDay.get(date)! } : {}),
      ...(hourly.has(date) ? { hourlySteps: hourly.get(date)! } : {}),
      ...(hourlyHr.has(date) ? { hourlyHr: hourlyHr.get(date)! } : {}),
      ...(bp.get(date) ?? {}),
      ...(height.has(date) ? { heightCm: height.get(date)! } : {}),
      ...(latest?.date === date ? { latestHr: latest.latestHr, latestHrAt: latest.latestHrAt, ...(latest.latestHrSource ? { latestHrSource: latest.latestHrSource } : {}) } : {}),
    };
    await put('healthDaily', `device-${date}`, summary, { date, source: 'device', keepDeleted: true, known: inRange(date) ? knownDaily : null });
    if (steps.has(date)) await put('stepLogs', `device-${date}`, { steps: Math.min(200000, Math.round(steps.get(date)!)), deviceName, sources: sourcesFor(date) }, { date, source: 'device', keepDeleted: true, known: inRange(date) ? knownSteps : null });
  }
  counts.days = dates.size;

  // Newest first with room for a week of Apple Watch stages: an oldest-first limit would cut off last night.
  const sleepRes = (await safe(() => h.readSamples({ dataType: 'sleep', startDate: new Date(Date.parse(startDate) - 86400000).toISOString(), endDate, limit: 3000, ascending: false })))?.samples ?? [];
  sources = collectSources(sources, 'sleep', sleepRes as SourcedSample[]);
  const sleep = sleepSegments(sleepRes as Parameters<typeof sleepSegments>[0]);
  const nights = sleepNights(sleep, tz).filter((x) => x.date >= startDay);
  for (const n of nights) {
    await put('sleepLogs', `device-sleep-${n.date}`, { startMinutes: n.startMinutes, endMinutes: n.endMinutes, durationMin: n.durationMin, ...(n.source ? { deviceName: sourceLabel({ sourceName: n.source }) } : {}) }, { date: n.date, source: 'device', keepDeleted: true });
    const stages = sleepStageMinutes(sleep, n, tz);
    if (Object.keys(stages).length) await put('healthDaily', `device-${n.date}`, { sleepMin: n.durationMin, ...stages }, { date: n.date, source: 'device', keepDeleted: true });
  }
  counts.sleep = nights.length;

  const weights = (await safe(() => h.readSamples({ dataType: 'weight', startDate, endDate, limit: 100 })))?.samples ?? [];
  sources = collectSources(sources, 'weight', weights as SourcedSample[]);
  for (const w of weights) {
    if (!(w.value >= 20 && w.value <= 400)) continue;
    const date = localDate(new Date(w.startDate).getTime(), tz);
    await put('weightLogs', deviceRecordId('weight', w.platformId, w.startDate), { kg: Math.round(w.value * 10) / 10 }, { date, source: 'device', keepDeleted: true });
  }
  counts.weight = weights.length;

  const workouts = (await safe(() => h.queryWorkouts({ startDate, endDate, limit: 100 })))?.workouts ?? [];
  sources = collectSources(sources, 'workouts', workouts.map((w) => ({ ...w, value: 1 })) as SourcedSample[]);
  // Heart rate during the newest workouts only: one extra read each.
  const withHr = new Set([...workouts].sort((a, b) => Date.parse(b.startDate) - Date.parse(a.startDate)).slice(0, 10));
  for (const w of workouts) {
    const bpm = withHr.has(w) ? ((await safe(() => h.readSamples({ dataType: 'heartRate', startDate: w.startDate, endDate: w.endDate, limit: 0 })))?.samples ?? []).map((x) => x.value).filter((v) => v >= 25 && v <= 250) : [];
    const km = (w.totalDistance ?? 0) / 1000;
    const activity = workoutActivity(String(w.workoutType));
    const date = localDate(new Date(w.startDate).getTime(), tz);
    await put(
      'workoutLogs',
      deviceRecordId('workout', w.platformId, w.startDate),
      { name: workoutName(String(w.workoutType)), durationMin: Math.round(w.duration / 60), sets: [], caloriesEst: Math.min(5000, Math.round(w.totalEnergyBurned ?? 0)),
        timeMinutes: Math.min(1439, Math.floor(localMinutes(new Date(w.startDate).getTime(), tz))),
        ...(activity ? { activity } : {}),
        ...(km > 0 && km <= 1000 ? { distanceKm: Math.round(km * 100) / 100 } : {}),
        ...(bpm.length ? { avgHr: Math.round(bpm.reduce((a, b) => a + b, 0) / bpm.length), maxHr: Math.round(Math.max(...bpm.slice(0, 20000))) } : {}),
        ...(sourceLabel(w) ? { deviceName: sourceLabel(w) } : {}),
      },
      { date, source: 'device', keepDeleted: true },
    );
  }
  counts.workouts = workouts.length;

  // Blood glucose written by a meter or CGM app to Health Connect / Apple Health (mg/dL on both). Each sample is
  // its own record (stable id), labelled as from the device; context is unknown, so it is stored as "random".
  const glucose = await perDay('bloodGlucose');
  let glucoseCount = 0;
  for (const g of glucose) {
    if (!validMgdl(g.value)) continue;
    const at = new Date(g.startDate).getTime();
    await put(
      'glucoseLogs',
      deviceRecordId('glucose', (g as { platformId?: string }).platformId, g.startDate),
      { mgdl: Math.round(g.value * 10) / 10, context: 'random', minutes: Math.min(1439, Math.floor(localMinutes(at, tz))), deviceName: sourceLabel(g) ?? deviceName },
      { date: localDate(at, tz), source: 'device', keepDeleted: true },
    );
    glucoseCount++;
  }
  counts.glucose = glucoseCount;

  if (epoch !== syncEpoch) throw new SyncCancelledError('disconnected');
  // Every platform query failed (permission removed, or Health Connect not answering): that is not a successful sync.
  if (queries > 0 && failedQueries === queries) throw Object.assign(new Error('health_no_data'), { code: 'health/no-access' });
  counts.pending = pending;
  // Does not set "connected": only connect and disconnect change that, so a sync can never undo a disconnect.
  await saveState({ lastSyncAt: serverTimestamp(), lastSyncCounts: counts, sources });
  return counts;
}
