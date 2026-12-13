import { describe, it, expect, vi } from 'vitest';

const ops: Array<[string, string, Record<string, unknown>]> = [];
const commit = vi.fn(() => Promise.resolve());
vi.mock('firebase/firestore', async (orig) => ({
  ...(await orig<typeof import('firebase/firestore')>()),
  doc: (_db: unknown, path?: string) => ({ path: path ?? 'auto', id: 'newId' }),
  collection: () => ({}),
  serverTimestamp: () => 'ts',
  setDoc: vi.fn(() => Promise.resolve()),
  writeBatch: () => ({
    set: (ref: { path: string }, data: Record<string, unknown>) => ops.push(['set', ref.path, data]),
    update: (ref: { path: string }, data: Record<string, unknown>) => ops.push(['update', ref.path, data]),
    commit,
  }),
}));
vi.mock('../../lib/firebase', () => ({ db: () => ({}) }));
vi.mock('../session', () => ({ currentUid: () => 'u1', useSession: { getState: () => ({ profile: { timezone: 'UTC' } }) } }));

import { replaceRecord } from '../records';

describe('replaceRecord (food Replace)', () => {
  it('saves the new entry and removes the old one in one atomic batch', async () => {
    const id = await replaceRecord('foodLogs', 'old1', { name: 'Idli', slot: 'breakfast' }, { date: '2026-12-13' });
    expect(id).toBe('newId');
    expect(commit).toHaveBeenCalledOnce();
    expect(ops.map(([op, path]) => [op, path])).toEqual([
      ['set', 'users/u1/foodLogs/newId'],
      ['update', 'users/u1/foodLogs/old1'],
    ]);
    expect(ops[0][2]).toMatchObject({ name: 'Idli', uid: 'u1', status: 'active', date: '2026-12-13' });
    expect(ops[1][2]).toMatchObject({ status: 'deleted' });
  });
});
