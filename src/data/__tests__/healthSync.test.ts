import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  setDoc: vi.fn(),
  getDoc: vi.fn(),
  upsert: vi.fn(),
  prefetch: vi.fn(),
  failAll: false,
  store: {} as Record<string, Array<Record<string, unknown>>>,
  workouts: [] as Array<Record<string, unknown>>,
}));
vi.mock('firebase/firestore', async (orig) => ({
  ...(await orig<typeof import('firebase/firestore')>()),
  doc: (_db: unknown, path: string) => ({ path }),
  getDoc: m.getDoc,
  setDoc: m.setDoc,
  serverTimestamp: () => 'ts',
}));
vi.mock('../../lib/firebase', () => ({ db: () => ({}) }));
vi.mock('../session', () => ({ currentUid: () => 'u1' }));
vi.mock('../../lib/platform', () => ({ isNative: () => true, platform: () => 'android' }));
vi.mock('../records', () => ({ upsertRecordStatus: m.upsert, prefetchRange: m.prefetch, userTz: () => 'UTC' }));
const today = new Date().toISOString().slice(0, 10);
/**
 * A Health Connect that behaves like the plugin on Android: daily averages of single measurements are refused, and a
 * limited read fills its page from the OLDEST record before sorting.
 */
vi.mock('@capgo/capacitor-health', () => {
  const between = (type: string, from: string, to: string) =>
    (m.store[type] ?? []).filter((x) => Date.parse(String(x.startDate)) >= Date.parse(from) && Date.parse(String(x.startDate)) < Date.parse(to)).sort((x, y) => Date.parse(String(x.startDate)) - Date.parse(String(y.startDate)));
  return {
    Health: {
      queryAggregated: vi.fn(async ({ dataType, startDate, endDate, bucket }: { dataType: string; startDate: string; endDate: string; bucket: string }) => {
        if (m.failAll) throw new Error('not allowed');
        if (['heartRateVariability', 'oxygenSaturation', 'respiratoryRate', 'totalCalories'].includes(dataType)) throw new Error(`Aggregated queries are not supported for ${dataType}`);
        if (dataType === 'steps' && !m.store.steps) return { samples: bucket === 'day' ? [{ startDate: `${today}T08:00:00Z`, value: 4200 }] : [] };
        const size = bucket === 'hour' ? 3600_000 : 86400_000;
        const groups = new Map<number, number[]>();
        for (const x of between(dataType, startDate, endDate)) {
          const k = Math.floor((Date.parse(String(x.startDate)) - Date.parse(startDate)) / size);
          groups.set(k, [...(groups.get(k) ?? []), Number(x.value)]);
        }
        return {
          samples: [...groups].map(([k, v]) => ({
            startDate: new Date(Date.parse(startDate) + k * size).toISOString(),
            endDate: new Date(Date.parse(startDate) + (k + 1) * size).toISOString(),
            value: v.reduce((x, y) => x + y, 0) / (dataType === 'heartRate' ? v.length : 1),
            values: { average: v.reduce((x, y) => x + y, 0) / v.length, min: Math.min(...v), max: Math.max(...v) },
          })),
        };
      }),
      readSamples: vi.fn(async ({ dataType, startDate, endDate, limit = 100, ascending = false }: { dataType: string; startDate: string; endDate: string; limit?: number; ascending?: boolean }) => {
        if (m.failAll) throw new Error('not allowed');
        const all = between(dataType, startDate, endDate);
        const page = limit > 0 ? all.slice(0, limit) : all;
        return { samples: ascending ? page : [...page].reverse() };
      }),
      queryWorkouts: vi.fn(async () => {
        if (m.failAll) throw new Error('not allowed');
        return { workouts: m.workouts };
      }),
    },
  };
});

import { disconnectHealth, SyncCancelledError, syncHealth } from '../healthSync';

const healthWrites = () => m.setDoc.mock.calls.map((c) => c[1]?.health).filter(Boolean);

describe('Health Connect sync results', () => {
  beforeEach(() => {
    vi.useRealTimers();
    m.failAll = false;
    m.store = {};
    m.workouts = [];
    m.setDoc.mockReset().mockResolvedValue(undefined);
    m.getDoc.mockReset().mockResolvedValue({ get: () => undefined });
    m.prefetch.mockReset().mockResolvedValue(new Map());
    m.upsert.mockReset().mockResolvedValue('written');
  });

  it('reports records it could not save (slow or offline) instead of a plain success', async () => {
    m.upsert.mockResolvedValueOnce('written').mockResolvedValueOnce('skipped');
    const c = await syncHealth(3);
    expect(c.days).toBe(1);
    expect(c.pending).toBe(1);
    expect(healthWrites().some((h) => Array.isArray(h.history) && h.history[0].pending === 1)).toBe(true);
  });

  it('a deleted row is not counted as pending', async () => {
    m.upsert.mockResolvedValue('deleted');
    expect((await syncHealth(3)).pending).toBe(0);
  });

  it('never marks the connection as connected, so it cannot undo a disconnect', async () => {
    await syncHealth(3);
    expect(healthWrites().some((h) => 'connected' in h && h.connected === true)).toBe(false);
  });

  it('stops writing when the user disconnects during the sync', async () => {
    m.upsert.mockImplementationOnce(async () => {
      await disconnectHealth();
      return 'written';
    });
    await expect(syncHealth(3)).rejects.toBeInstanceOf(SyncCancelledError);
    expect(m.upsert).toHaveBeenCalledTimes(1);
    expect(healthWrites().filter((h) => 'connected' in h).map((h) => h.connected)).toEqual([false]);
  });

  it('fails when every Health Connect query failed (permission removed)', async () => {
    m.failAll = true;
    await expect(syncHealth(3)).rejects.toMatchObject({ code: 'health/no-access' });
  });
});

describe('what a watch wrote reaches the app (Android behaviour)', () => {
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const at = (day: string, time: string) => `${day}T${time}Z`;
  const saved = (collection: string, id: string) => Object.assign({}, ...m.upsert.mock.calls.filter((c) => c[0] === collection && c[1] === id).map((c) => c[2]));
  const watch = { sourceId: 'com.sec.android.app.shealth', sourceName: 'samsung SM-R960' };
  beforeEach(() => {
    vi.useRealTimers();
    m.failAll = false;
    m.store = {};
    m.workouts = [];
    m.setDoc.mockReset().mockResolvedValue(undefined);
    m.getDoc.mockReset().mockResolvedValue({ get: () => undefined });
    m.prefetch.mockReset().mockResolvedValue(new Map());
    m.upsert.mockReset().mockResolvedValue('written');
  });

  it('syncs HRV, blood oxygen, breathing rate and total calories, which have no daily average on the platform', async () => {
    m.store = {
      heartRateVariability: [40, 60].map((value, i) => ({ startDate: at(yesterday, `0${i + 2}:00:00`), endDate: at(yesterday, `0${i + 2}:00:00`), value, ...watch })),
      oxygenSaturation: [96, 98].map((value, i) => ({ startDate: at(yesterday, `0${i + 2}:00:00`), endDate: at(yesterday, `0${i + 2}:00:00`), value, ...watch })),
      respiratoryRate: [{ startDate: at(yesterday, '03:00:00'), endDate: at(yesterday, '03:00:00'), value: 14.2, ...watch }],
      totalCalories: [
        { startDate: at(yesterday, '00:00:00'), endDate: at(yesterday, '23:00:00'), value: 2100, ...watch },
        { startDate: at(yesterday, '00:00:00'), endDate: at(yesterday, '23:00:00'), value: 1900, sourceId: 'com.google.android.apps.fitness' },
      ],
    };
    await syncHealth(3);
    // Two apps counting the same day are not added together.
    expect(saved('healthDaily', `device-${yesterday}`)).toMatchObject({ hrvMs: 50, spo2: 97, respRate: 14.2, totalKcal: 2100 });
  });

  it('shows the newest heart rate reading, not the oldest of the range', async () => {
    m.store = {
      heartRate: [
        { startDate: at(yesterday, '01:00:00'), endDate: at(yesterday, '01:00:00'), value: 51, ...watch },
        { startDate: at(yesterday, '20:05:00'), endDate: at(yesterday, '20:05:00'), value: 88, ...watch },
        { startDate: at(yesterday, '20:40:00'), endDate: at(yesterday, '20:40:00'), value: 72, ...watch },
      ],
    };
    await syncHealth(3);
    const d = saved('healthDaily', `device-${yesterday}`);
    expect(d).toMatchObject({ latestHr: 72, latestHrAt: Date.parse(at(yesterday, '20:40:00')), latestHrSource: 'samsung SM-R960', heartRateMin: 51, heartRateMax: 88 });
    expect(d.hourlyHr).toEqual([{ hour: 1, avg: 51, min: 51, max: 51 }, { hour: 20, avg: 80, min: 72, max: 88 }]);
  });

  it('does not lose the newest days when a watch writes more records than one page holds', async () => {
    const day = (n: number) => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);
    m.store = {
      oxygenSaturation: [2, 1].flatMap((n) => Array.from({ length: 900 }, (_, i) => ({ startDate: new Date(Date.parse(at(day(n), '00:00:00')) + i * 60_000).toISOString(), endDate: at(day(n), '23:59:00'), value: n === 1 ? 97 : 95, ...watch }))),
    };
    await syncHealth(3);
    expect(saved('healthDaily', `device-${day(1)}`).spo2).toBe(97);
  });

  it('reads sleep stages inside a Health Connect session and leaves awake time out', async () => {
    m.store = {
      sleep: [
        {
          startDate: at(yesterday, '00:00:00'), endDate: at(yesterday, '07:00:00'), value: 420, ...watch,
          stages: [
            { startDate: at(yesterday, '00:00:00'), endDate: at(yesterday, '03:00:00'), stage: 'light' },
            { startDate: at(yesterday, '03:00:00'), endDate: at(yesterday, '04:30:00'), stage: 'deep' },
            { startDate: at(yesterday, '04:30:00'), endDate: at(yesterday, '05:00:00'), stage: 'awake' },
            { startDate: at(yesterday, '05:00:00'), endDate: at(yesterday, '07:00:00'), stage: 'rem' },
          ],
        },
      ],
    };
    await syncHealth(3);
    expect(saved('sleepLogs', `device-sleep-${yesterday}`)).toMatchObject({ durationMin: 390 });
    expect(saved('healthDaily', `device-${yesterday}`)).toMatchObject({ sleepMin: 390, sleep_light: 180, sleep_deep: 90, sleep_rem: 120, sleep_awake: 30 });
  });

  it('keeps distance, activity, time and heart rate of a workout', async () => {
    m.workouts = [{ workoutType: 'running', duration: 1800, startDate: at(yesterday, '06:00:00'), endDate: at(yesterday, '06:30:00'), totalDistance: 5012, totalEnergyBurned: 320, platformId: 'w1', ...watch }];
    m.store = { heartRate: [140, 160].map((value, i) => ({ startDate: at(yesterday, `06:1${i}:00`), endDate: at(yesterday, `06:1${i}:00`), value, ...watch })) };
    await syncHealth(3);
    expect(saved('workoutLogs', 'device-workout-w1')).toMatchObject({ activity: 'run', distanceKm: 5.01, avgHr: 150, maxHr: 160, timeMinutes: 360, caloriesEst: 320 });
  });

  it('records which apps and watches really sent data', async () => {
    m.store = { oxygenSaturation: [{ startDate: at(yesterday, '02:00:00'), endDate: at(yesterday, '02:00:00'), value: 97, sourceId: 'com.fitbit.FitbitMobile', sourceName: 'com.fitbit.FitbitMobile' }] };
    await syncHealth(3);
    const sources = healthWrites().find((h) => h.sources)?.sources;
    expect(sources).toEqual([{ app: 'com.fitbit.FitbitMobile', name: 'Fitbit', types: ['oxygenSaturation'], lastAt: Date.parse(at(yesterday, '02:00:00')) }]);
  });

  it('a type the watch does not write stays empty instead of zero', async () => {
    await syncHealth(3);
    const d = saved('healthDaily', `device-${today}`);
    for (const k of ['hrvMs', 'spo2', 'respRate', 'heartRateAvg', 'latestHr', 'totalKcal']) expect(d).not.toHaveProperty(k);
  });
});
