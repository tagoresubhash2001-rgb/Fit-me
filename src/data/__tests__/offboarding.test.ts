import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/firebase', () => ({ db: () => ({}), storage: async () => ({}) }));
import { exportToCsv, toPlain, USER_COLLECTIONS, SETTINGS_DOCS, type ExportData } from '../../data/offboarding';
import { readFileSync } from 'node:fs';

describe('offboarding export', () => {
  it('writes every record field as one CSV row, quoting commas, quotes and new lines', () => {
    const data: ExportData = {
      exportedAt: '2026-12-05T00:00:00.000Z',
      uid: 'u1',
      profile: { name: 'Asha, R', heightCm: 160 },
      foodLogs: [{ id: 'f1', date: '2026-12-04', name: 'Idli "soft"', calories: 120, note: 'line1\nline2' }],
      settings: { consents: { health: true }, privacy: null },
      entitlement: null,
    };
    const csv = exportToCsv(data);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('collection,id,date,field,value');
    expect(csv).toContain('profile,u1,,name,"Asha, R"');
    expect(csv).toContain('foodLogs,f1,2026-12-04,name,"Idli ""soft"""');
    expect(csv).toContain('foodLogs,f1,2026-12-04,note,"line1\nline2"');
    expect(csv).toContain('settings,consents,,health,true');
    expect(csv).not.toContain('settings,privacy');
    expect(csv).not.toContain('foodLogs,f1,2026-12-04,id,');
  });

  it('turns nested values into JSON and leaves plain values alone', () => {
    expect(toPlain({ a: [1, { b: 'x' }] })).toEqual({ a: [1, { b: 'x' }] });
    const csv = exportToCsv({ exportedAt: 'x', uid: 'u', plans: [{ id: 'p', days: [{ d: 1 }] }] });
    expect(csv).toContain('plans,p,,days,"[{""d"":1}]"');
  });

  it('covers every owner-only collection and settings document in the Security Rules', () => {
    const rules = readFileSync('firestore.rules', 'utf8');
    const list = rules.match(/collection in \[([^\]]+)\]/)![1];
    const ruled = [...list.matchAll(/'(\w+)'/g)].map((m) => m[1]);
    for (const c of ruled) expect(USER_COLLECTIONS).toContain(c);
    const settings = rules.match(/docId in \[([^\]]+)\]/)![1];
    for (const s of [...settings.matchAll(/'(\w+)'/g)].map((m) => m[1])) expect(SETTINGS_DOCS).toContain(s);
  });
});
