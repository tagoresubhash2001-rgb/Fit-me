import { describe, it, expect } from 'vitest';
import { estimatedMaxHr, hrZones, zoneOf, hrvVsBaseline } from '../heart';
import { bedtimeSpread } from '../progress';
import { dailySteps, stepSummary, peakHour } from '../steps';
import { hourlyByLocalDay, pushHistory } from '../healthSync';

describe('heart rate zones', () => {
  it('estimates max heart rate with the Tanaka formula and refuses odd ages', () => {
    expect(estimatedMaxHr(40)).toBe(180);
    expect(estimatedMaxHr(5)).toBeNull();
    expect(estimatedMaxHr(undefined)).toBeNull();
  });
  it('builds five touching zones and places a heart rate', () => {
    const z = hrZones(180);
    expect(z.map((x) => [x.min, x.max])).toEqual([[90, 107], [108, 125], [126, 143], [144, 161], [162, 180]]);
    expect(zoneOf(120, z)).toBe(2);
    expect(zoneOf(60, z)).toBe(0);
    expect(zoneOf(195, z)).toBe(5);
    expect(hrZones(null)).toEqual([]);
  });
  it('compares HRV only with the person own baseline, needing 5 earlier days', () => {
    expect(hrvVsBaseline(40, [50, 52, 48, 51, 49])).toBe('lower');
    expect(hrvVsBaseline(50, [50, 52, 48, 51, 49])).toBe('usual');
    expect(hrvVsBaseline(70, [50, 52, 48, 51, 49])).toBe('higher');
    expect(hrvVsBaseline(40, [50, 52])).toBeNull();
  });
});

describe('sleep consistency', () => {
  it('treats bedtimes either side of midnight as close', () => {
    expect(bedtimeSpread([23 * 60 + 30, 30, 23 * 60 + 30, 30])).toBe(30);
    expect(bedtimeSpread([22 * 60, 22 * 60, 22 * 60])).toBe(0);
    expect(bedtimeSpread([22 * 60])).toBeNull();
  });
});

describe('step trends', () => {
  const rows = [
    { id: 'device-2026-12-01', date: '2026-12-01', steps: 9000 },
    { id: 'phone-2026-12-01', date: '2026-12-01', steps: 9500 }, // same walk counted by the phone: not added
    { id: 'manual-2026-12-01', date: '2026-12-01', steps: 20000 },
    { id: 'manual-2026-12-02', date: '2026-12-02', steps: 4000 },
    { id: 'phone-2026-12-03', date: '2026-12-03', steps: 8100 },
  ];
  it('never sums sources and keeps the source of each day', () => {
    expect(dailySteps(rows, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])).toEqual([
      { date: '2026-12-01', steps: 9000, source: 'health' },
      { date: '2026-12-02', steps: 4000, source: 'manual' },
      { date: '2026-12-03', steps: 8100, source: 'phone' },
      { date: '2026-12-04', steps: 0, source: null },
    ]);
  });
  it('summarises a period without counting empty days as zero', () => {
    const s = stepSummary(
      [
        { date: '2026-12-01', steps: 9000 },
        { date: '2026-12-02', steps: 8500 },
        { date: '2026-12-03', steps: 8100 },
        { date: '2026-12-04', steps: 0 },
      ],
      8000,
    );
    expect(s).toEqual({ total: 25600, average: 8533, best: { date: '2026-12-01', steps: 9000 }, daysWithData: 3, goalDays: 3, goalStreak: 3 });
    expect(stepSummary([], 8000).best).toBeNull();
  });
  it('finds the busiest hour', () => {
    const h = new Array(24).fill(0);
    h[18] = 3000;
    h[8] = 1200;
    expect(peakHour(h)).toBe(18);
    expect(peakHour(new Array(24).fill(0))).toBeNull();
  });
  it('buckets hourly samples by local hour', () => {
    const m = hourlyByLocalDay(
      [
        { startDate: '2026-12-01T03:00:00Z', endDate: '2026-12-01T04:00:00Z', value: 500 }, // 08:30 IST
        { startDate: '2026-12-01T03:30:00Z', endDate: '2026-12-01T04:00:00Z', value: 100 }, // 09:00 IST
      ],
      'Asia/Kolkata',
    );
    const day = m.get('2026-12-01')!;
    expect(day[8]).toBe(500);
    expect(day[9]).toBe(100);
  });
  it('keeps the 10 newest sync entries', () => {
    let h = pushHistory(undefined, { at: 1, ok: true });
    for (let i = 2; i <= 12; i++) h = pushHistory(h, { at: i, ok: i % 2 === 0 });
    expect(h).toHaveLength(10);
    expect(h[0].at).toBe(12);
  });
});

import { latestReading, heartSeriesKey } from '../heart';

describe('latestReading', () => {
  it('picks the newest single reading across days, with its source', () => {
    expect(
      latestReading([
        { date: '2026-12-12', latestHr: 70, latestHrAt: 1000, latestHrSource: 'Fitbit' },
        { date: '2026-12-13', latestHr: 64, latestHrAt: 2000, deviceName: 'Health Connect' },
      ]),
    ).toEqual({ bpm: 64, at: 2000, source: 'Health Connect' });
  });
  it('is null when the device sent no reading (never a made-up number)', () => {
    expect(latestReading([{ date: '2026-12-13', restingHr: 60 }])).toBeNull();
  });
});

describe('heartSeriesKey', () => {
  it('prefers the daily average, falls back to resting, else nothing', () => {
    expect(heartSeriesKey([{ date: 'a', heartRateAvg: 72, restingHr: 60 }])).toBe('heartRateAvg');
    expect(heartSeriesKey([{ date: 'a', restingHr: 60 }])).toBe('restingHr');
    expect(heartSeriesKey([{ date: 'a' }])).toBeNull();
  });
});
