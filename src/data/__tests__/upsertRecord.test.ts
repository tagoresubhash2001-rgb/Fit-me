import { describe, it, expect, vi, beforeEach } from 'vitest';

const fs = vi.hoisted(() => ({
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}));
vi.mock('firebase/firestore', async (orig) => ({
  ...(await orig<typeof import('firebase/firestore')>()),
  doc: (_db: unknown, path: string) => ({ path }),
  getDoc: fs.getDoc,
  setDoc: fs.setDoc,
  updateDoc: fs.updateDoc,
  serverTimestamp: () => 'ts',
}));
vi.mock('../../lib/firebase', () => ({ db: () => ({}) }));
vi.mock('../session', () => ({ currentUid: () => 'u1', useSession: { getState: () => ({ profile: { timezone: 'UTC' } }) } }));

import { upsertRecord } from '../records';

const snap = (data: Record<string, unknown> | null) => ({ exists: () => !!data, get: (k: string) => data?.[k] });

describe('upsertRecord (device sync writes)', () => {
  beforeEach(() => {
    vi.useRealTimers();
    fs.getDoc.mockReset();
    fs.setDoc.mockReset().mockReturnValue(new Promise(() => undefined)); // the server never answers (offline)
    fs.updateDoc.mockReset().mockReturnValue(new Promise(() => undefined));
  });

  it('never waits for the server: resolves while the write is still pending', async () => {
    fs.getDoc.mockResolvedValue(snap(null));
    await expect(upsertRecord('stepLogs', 'device-2026-12-13', { steps: 10 }, { date: '2026-12-13', source: 'device' })).resolves.toBe(true);
    expect(fs.setDoc).toHaveBeenCalledOnce();
  });

  it('keeps a row the user deleted deleted when keepDeleted is set', async () => {
    fs.getDoc.mockResolvedValue(snap({ status: 'deleted' }));
    await expect(upsertRecord('stepLogs', 'device-x', { steps: 10 }, { date: '2026-12-13', source: 'device', keepDeleted: true })).resolves.toBe(false);
    expect(fs.updateDoc).not.toHaveBeenCalled();
  });

  it('updates an existing active row without touching createdAt', async () => {
    fs.getDoc.mockResolvedValue(snap({ status: 'active' }));
    await upsertRecord('stepLogs', 'device-x', { steps: 12 }, { date: '2026-12-13', source: 'device', keepDeleted: true });
    expect(fs.updateDoc.mock.calls[0][1]).toMatchObject({ steps: 12, status: 'active' });
    expect(fs.updateDoc.mock.calls[0][1]).not.toHaveProperty('createdAt');
  });

  it('skips the row instead of hanging when even the cache read is stuck', async () => {
    vi.useFakeTimers();
    fs.getDoc.mockReturnValue(new Promise(() => undefined));
    const p = upsertRecord('stepLogs', 'device-x', { steps: 1 }, { date: '2026-12-13', source: 'device' });
    await vi.advanceTimersByTimeAsync(6000);
    await expect(p).resolves.toBe(false);
    expect(fs.setDoc).not.toHaveBeenCalled();
  });
});
