import { describe, expect, it } from 'vitest';
import { MAX_OCCURRENCES, missedItems, occurrences, suggestDay } from '../planner';

describe('planner', () => {
  it('repeats by rule up to the end date', () => {
    expect(occurrences('2026-11-30', 'none', '2026-12-31')).toEqual(['2026-11-30']);
    expect(occurrences('2026-11-30', 'daily', '2026-12-02')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
    // 30 Nov 2026 is a Monday.
    expect(occurrences('2026-11-30', 'weekly', '2026-12-21')).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21']);
    expect(occurrences('2026-12-04', 'weekdays', '2026-12-08')).toEqual(['2026-12-04', '2026-12-07', '2026-12-08']);
    expect(occurrences('2026-11-30', 'daily', '2028-01-01')).toHaveLength(MAX_OCCURRENCES);
  });
  it('finds missed items, oldest first, and suggests a day', () => {
    const items = [
      { id: 'a', date: '2026-11-28', status: 'planned', timeMinutes: 420 },
      { id: 'b', date: '2026-11-29', status: 'planned', timeMinutes: 480 },
      { id: 'c', date: '2026-11-29', status: 'planned', timeMinutes: 1200 },
      { id: 'd', date: '2026-11-27', status: 'completed', timeMinutes: 420 },
      { id: 'e', date: '2026-11-26', status: 'skipped', timeMinutes: null },
    ];
    expect(missedItems(items, '2026-11-29', 720).map((i) => i.id)).toEqual(['a', 'b']);
    expect(suggestDay(items[0], '2026-11-29', 360)).toBe('2026-11-29');
    expect(suggestDay(items[0], '2026-11-29', 720)).toBe('2026-11-30');
  });
});
