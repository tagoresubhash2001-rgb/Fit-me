import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  setDoc: vi.fn(),
  getDoc: vi.fn(),
  upsert: vi.fn(),
  prefetch: vi.fn(),
  failAll: false,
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
vi.mock('@capgo/capacitor-health', () => ({
  Health: {
    queryAggregated: vi.fn(async ({ dataType }: { dataType: string }) => {
      if (m.failAll) throw new Error('not allowed');
      return { samples: dataType === 'steps' ? [{ startDate: `${today}T08:00:00Z`, value: 4200 }] : [] };
    }),
    readSamples: vi.fn(async () => {
      if (m.failAll) throw new Error('not allowed');
      return { samples: [] };
    }),
    queryWorkouts: vi.fn(async () => {
      if (m.failAll) throw new Error('not allowed');
      return { workouts: [] };
    }),
  },
}));

import { disconnectHealth, SyncCancelledError, syncHealth } from '../healthSync';

const healthWrites = () => m.setDoc.mock.calls.map((c) => c[1]?.health).filter(Boolean);

describe('Health Connect sync results', () => {
  beforeEach(() => {
    vi.useRealTimers();
    m.failAll = false;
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
