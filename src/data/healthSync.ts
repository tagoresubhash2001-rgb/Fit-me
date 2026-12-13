import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import type { HealthDataType } from '@capgo/capacitor-health';
import { db } from '../lib/firebase';
import { singleFlight, withTimeout } from '../lib/capabilities';
import { isNative, platform } from '../lib/platform';
import { prefetchRange, upsertRecordStatus, userTz } from './records';
import { currentUid } from './session';
import { addDays, localDate, localMinutes } from '../domain/dates';
import { validMgdl } from '../domain/glucose';
import { byLocalDay, deviceRecordId, hourlyByLocalDay, pushHistory, sleepNights, sleepStageMinutes, workoutName, type SyncEntry } from '../domain/healthSync';

/**
 * Apple Health (iOS, includes Apple Watch) and Health Connect (Android, includes Wear OS, Samsung Health,
 * Fitbit and other apps that write to it). Google Fit is not used: its APIs are deprecated and shutting down.
 * Browsers cannot read watch or health-platform data, so on the web this module reports "unavailable".
 */
const BASE_TYPES: HealthDataType[] = ['steps', 'distance', 'calories', 'totalCalories', 'heartRate', 'restingHeartRate', 'heartRateVariability', 'oxygenSaturation', 'respiratoryRate', 'sleep', 'workouts', 'weight', 'bodyFat', 'bloodGlucose'];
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
  const stored = (snap?.get('health') ?? {}) as { connected?: boolean; lastSyncAt?: { toMillis(): number }; lastSyncCounts?: Record<string, number>; history?: SyncEntry[] };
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
    history: Array.isArray(stored.history) ? stored.history : [],
  };
}

export async function connectHealth(): Promise<'granted' | 'denied' | 'unavailable'> {
  return singleFlight('connect_health', async () => {
    if (!(await healthAvailable())) return 'unavailable';
    const res = await withTimeout((await healthPlugin()).Health.requestAuthorization({ read: HEALTH_TYPES }), 45000, 'health_request_auth');
    // iOS does not reveal whether reading was allowed, so treat the completed request as connected.
    const ok = platform() === 'ios' || res.readAuthorized.length > 0;
    await saveState({ connected: ok, grantedTypes: res.readAuthorized, connectedAt: serverTimestamp() });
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
  const startDate = new Date(`${startDay}T00:00:00`).toISOString();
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
  const hourStart = new Date(`${addDays(localDate(Date.now(), tz), -1)}T00:00:00`).toISOString();

  const [steps, distance, energy, totalEnergy, hrRes, resting, hrv, spo2, resp, wristTemp, exerciseMin, hourlyRes, fatRes, stepSamplesRes, latestHrRes] =
    await Promise.all([
      daily('steps'),
      daily('distance'),
      daily('calories'),
      daily('totalCalories'),
      safe(() => h.queryAggregated({ dataType: 'heartRate', startDate, endDate, bucket: 'day', aggregation: ['average', 'min', 'max'] })),
      avgByDay('restingHeartRate'),
      avgByDay('heartRateVariability'),
      avgByDay('oxygenSaturation'),
      avgByDay('respiratoryRate'),
      platform() === 'ios' ? avgByDay('appleSleepingWristTemperature') : Promise.resolve(new Map<string, number>()),
      platform() === 'ios' ? daily('exerciseTime') : Promise.resolve(new Map<string, number>()),
      safe(() => h.queryAggregated({ dataType: 'steps', startDate: hourStart, endDate, bucket: 'hour', aggregation: 'sum' })),
      safe(() => h.readSamples({ dataType: 'bodyFat', startDate, endDate, limit: 50 })),
      safe(() => h.readSamples({ dataType: 'steps', startDate, endDate, limit: 1000 })),
      // The newest single heart rate reading (newest first), shown with its time.
      safe(() => h.readSamples({ dataType: 'heartRate', startDate, endDate, limit: 1, ascending: false })),
    ]);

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
  const stepSamples = stepSamplesRes?.samples ?? [];
  const sourcesByDay = new Map<string, Set<string>>();
  for (const x of stepSamples) {
    if (!x.sourceName) continue;
    const d = localDate(new Date(x.startDate).getTime(), tz);
    if (!sourcesByDay.has(d)) sourcesByDay.set(d, new Set());
    sourcesByDay.get(d)!.add(String(x.sourceName).slice(0, 40));
  }
  const sourcesFor = (d: string) => [...(sourcesByDay.get(d) ?? [])].slice(0, 6);

  // Latest reading: kept on the day it was measured, only when it is a believable heart rate.
  const lastHr = latestHrRes?.samples?.[0];
  const lastHrAt = lastHr ? new Date(lastHr.startDate).getTime() : NaN;
  const latest =
    lastHr && Number.isFinite(lastHrAt) && lastHr.value >= 25 && lastHr.value <= 250
      ? { date: localDate(lastHrAt, tz), latestHr: Math.round(lastHr.value), latestHrAt: lastHrAt, ...(lastHr.sourceName ? { latestHrSource: String(lastHr.sourceName).slice(0, 40) } : {}) }
      : null;

  const dates = new Set([...(latest ? [latest.date] : []), ...steps.keys(), ...distance.keys(), ...energy.keys(), ...hrByDay.keys(), ...resting.keys(), ...hrv.keys(), ...spo2.keys(), ...resp.keys(), ...wristTemp.keys(), ...exerciseMin.keys(), ...fatByDay.keys(), ...hourly.keys()]);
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
      // Health Connect reports SpO2 as a percentage, HealthKit as a fraction.
      ...(spo2.has(date) ? { spo2: Math.round((spo2.get(date)! <= 1 ? spo2.get(date)! * 100 : spo2.get(date)!) * 10) / 10 } : {}),
      ...(resp.has(date) ? { respRate: Math.round(resp.get(date)! * 10) / 10 } : {}),
      ...(wristTemp.has(date) ? { wristTempC: Math.round(wristTemp.get(date)! * 100) / 100 } : {}),
      ...(exerciseMin.has(date) ? { activeMin: Math.round(exerciseMin.get(date)!) } : {}),
      ...(fatByDay.has(date) ? { bodyFatPct: fatByDay.get(date)! } : {}),
      ...(hourly.has(date) ? { hourlySteps: hourly.get(date)! } : {}),
      ...(latest?.date === date ? { latestHr: latest.latestHr, latestHrAt: latest.latestHrAt, ...(latest.latestHrSource ? { latestHrSource: latest.latestHrSource } : {}) } : {}),
    };
    await put('healthDaily', `device-${date}`, summary, { date, source: 'device', keepDeleted: true, known: inRange(date) ? knownDaily : null });
    if (steps.has(date)) await put('stepLogs', `device-${date}`, { steps: Math.min(200000, Math.round(steps.get(date)!)), deviceName, sources: sourcesFor(date) }, { date, source: 'device', keepDeleted: true, known: inRange(date) ? knownSteps : null });
  }
  counts.days = dates.size;

  const sleep = (await safe(() => h.readSamples({ dataType: 'sleep', startDate: new Date(Date.parse(startDate) - 86400000).toISOString(), endDate, limit: 500, ascending: true })))?.samples ?? [];
  const nights = sleepNights(
    sleep.map((s) => ({ startDate: s.startDate, endDate: s.endDate, value: s.value, sourceName: s.sourceName, state: (s as { sleepState?: string }).sleepState })),
    tz,
  );
  for (const n of nights) {
    await put('sleepLogs', `device-sleep-${n.date}`, { startMinutes: n.startMinutes, endMinutes: n.endMinutes, durationMin: n.durationMin }, { date: n.date, source: 'device', keepDeleted: true });
    const stages = sleepStageMinutes(sleep.map((s) => ({ startDate: s.startDate, endDate: s.endDate, state: (s as { sleepState?: string }).sleepState })), n, tz);
    if (Object.keys(stages).length) await put('healthDaily', `device-${n.date}`, { sleepMin: n.durationMin, ...stages }, { date: n.date, source: 'device', keepDeleted: true });
  }
  counts.sleep = nights.length;

  const weights = (await safe(() => h.readSamples({ dataType: 'weight', startDate, endDate, limit: 100 })))?.samples ?? [];
  for (const w of weights) {
    if (!(w.value >= 20 && w.value <= 400)) continue;
    const date = localDate(new Date(w.startDate).getTime(), tz);
    await put('weightLogs', deviceRecordId('weight', w.platformId, w.startDate), { kg: Math.round(w.value * 10) / 10 }, { date, source: 'device', keepDeleted: true });
  }
  counts.weight = weights.length;

  const workouts = (await safe(() => h.queryWorkouts({ startDate, endDate, limit: 100 })))?.workouts ?? [];
  for (const w of workouts) {
    const date = localDate(new Date(w.startDate).getTime(), tz);
    await put(
      'workoutLogs',
      deviceRecordId('workout', w.platformId, w.startDate),
      { name: workoutName(String(w.workoutType)), durationMin: Math.round(w.duration / 60), sets: [], caloriesEst: Math.min(5000, Math.round(w.totalEnergyBurned ?? 0)) },
      { date, source: 'device', keepDeleted: true },
    );
  }
  counts.workouts = workouts.length;

  // Blood glucose written by a meter or CGM app to Health Connect / Apple Health (mg/dL on both). Each sample is
  // its own record (stable id), labelled as from the device; context is unknown, so it is stored as "random".
  const glucose = (await safe(() => h.readSamples({ dataType: 'bloodGlucose', startDate, endDate, limit: 500 })))?.samples ?? [];
  let glucoseCount = 0;
  for (const g of glucose) {
    if (!validMgdl(g.value)) continue;
    const at = new Date(g.startDate).getTime();
    await put(
      'glucoseLogs',
      deviceRecordId('glucose', g.platformId, g.startDate),
      { mgdl: Math.round(g.value * 10) / 10, context: 'random', minutes: Math.min(1439, Math.floor(localMinutes(at, tz))), deviceName: g.sourceName ? String(g.sourceName).slice(0, 40) : deviceName },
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
  await saveState({ lastSyncAt: serverTimestamp(), lastSyncCounts: counts });
  return counts;
}
