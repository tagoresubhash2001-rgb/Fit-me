import { describe, expect, it } from 'vitest';
import { WEARABLE_BRANDS, receivedFrom } from '../wearables';
import { collectSources, sourceLabel, totalFromOneSource, averageByDay, sleepSegments, hourlyHeart, validBloodPressure, workoutActivity } from '../healthSync';
import { readingState } from '../heart';

const brand = (id: string) => WEARABLE_BRANDS.find((b) => b.id === id)!;

describe('a brand counts as connected only when its data arrived', () => {
  it('needs records from that brand, not just an entry in the list', () => {
    expect(receivedFrom(brand('samsung'), [])).toBeNull();
    expect(receivedFrom(brand('samsung'), [{ app: 'com.fitbit.FitbitMobile', types: ['steps'], lastAt: 5 }])).toBeNull();
    expect(receivedFrom(brand('samsung'), [{ app: 'com.sec.android.app.shealth', types: ['steps'], lastAt: 5 }, { app: 'com.sec.android.app.shealth', types: ['heartRate', 'steps'], lastAt: 9 }])).toEqual({ types: ['steps', 'heartRate'], lastAt: 9 });
  });
  it('recognises Apple Watch by the bundle id prefix only', () => {
    expect(receivedFrom(brand('apple'), [{ app: 'com.apple.health.1A2B', types: ['heartRate'], lastAt: 1 }])).not.toBeNull();
    expect(receivedFrom(brand('apple'), [{ app: 'com.apple.healthier', types: ['heartRate'], lastAt: 1 }])).toBeNull();
  });
  it('no brand is marked as tested before a real device test', () => {
    expect(WEARABLE_BRANDS.every((b) => b.verification === 'awaitingHardware')).toBe(true);
  });
});

describe('health record helpers', () => {
  const s = (startDate: string, value: number, sourceId?: string) => ({ startDate, endDate: startDate, value, sourceId, sourceName: sourceId });
  it('names the source app and keeps a watch name', () => {
    expect(sourceLabel({ sourceId: 'com.huami.watch.hmwatchmanager', sourceName: 'com.huami.watch.hmwatchmanager' })).toBe('Zepp');
    expect(sourceLabel({ sourceId: 'com.garmin.android.apps.connectmobile', sourceName: 'Garmin Venu 3' })).toBe('Garmin Venu 3');
    expect(sourceLabel({})).toBeUndefined();
  });
  it('never adds two sources of the same day', () => {
    expect(totalFromOneSource([s('2026-12-20T05:00:00Z', 100, 'a'), s('2026-12-20T06:00:00Z', 50, 'a'), s('2026-12-20T05:00:00Z', 120, 'b')], 'UTC').get('2026-12-20')).toBe(150);
  });
  it('leaves impossible values out of the average', () => {
    const m = averageByDay([s('2026-12-20T05:00:00Z', 97), s('2026-12-20T06:00:00Z', 0), s('2026-12-20T07:00:00Z', 99)], 'UTC', { min: 50, max: 100 });
    expect(m.get('2026-12-20')).toBe(98);
  });
  it('reads both sleep formats', () => {
    const [night] = [sleepSegments([{ ...s('2026-12-20T00:00:00Z', 60), stages: [{ startDate: '2026-12-20T00:00:00Z', endDate: '2026-12-20T01:00:00Z', stage: 'deep' }] }])];
    expect(night).toMatchObject([{ state: 'deep' }]);
    expect(sleepSegments([{ ...s('2026-12-20T00:00:00Z', 60), sleepState: 'rem' }])).toMatchObject([{ state: 'rem' }]);
  });
  it('hourly heart rate uses the local hour and skips empty hours', () => {
    const m = hourlyHeart([{ startDate: '2026-12-20T18:30:00Z', values: { average: 61.6, min: 55, max: 70 } }, { startDate: '2026-12-20T19:30:00Z', value: 0 }], 'Asia/Kolkata');
    expect(m.get('2026-12-21')).toEqual([{ hour: 0, avg: 62, min: 55, max: 70 }]);
  });
  it('checks blood pressure pairs, workout kinds and source lists', () => {
    expect(validBloodPressure(120, 80)).toBe(true);
    expect(validBloodPressure(80, 120)).toBe(false);
    expect(validBloodPressure(120, undefined)).toBe(false);
    expect([workoutActivity('running'), workoutActivity('hiking'), workoutActivity('biking'), workoutActivity('yoga')]).toEqual(['run', 'walk', 'ride', undefined]);
    expect(collectSources([], 'steps', [s('bad', 1, 'a')])).toEqual([]);
  });
});

describe('readingState', () => {
  it('is never "live"', () => {
    const now = Date.parse('2026-12-21T10:00:00Z');
    expect(readingState(now - 60_000, now)).toBe('latest');
    expect(readingState(now - 25 * 3600_000, now)).toBe('historical');
    expect(readingState(null, now)).toBe('unavailable');
  });
});
