import { describe, expect, it } from 'vitest';
import { buildReport, periodFor, type ReportInput } from '../report';

const base: ReportInput = {
  from: '2026-11-23',
  to: '2026-11-29',
  kind: 'week',
  targets: { calories: 2000, proteinG: 120, carbsG: 220, fatG: 60, waterMl: 2500, steps: 8000 },
  food: [],
  water: [],
  steps: [],
  sleep: [],
  weight: [],
  workouts: [],
  heart: [],
};
const n = (calories: number, proteinG = 0) => ({ calories, proteinG, carbsG: 0, fatG: 0, fiberG: 0 });

describe('reports', () => {
  it('no data gives nulls, never invented numbers', () => {
    const r = buildReport(base);
    expect(r.days).toBe(7);
    expect(r.calories.avg).toBeNull();
    expect(r.water.avgMl).toBeNull();
    expect(r.weight.change).toBeNull();
    expect(r.heart.avg).toBeNull();
    expect(r.calories.series).toHaveLength(7);
    expect(r.calories.series.every((p) => p.value === null)).toBe(true);
  });

  it('averages per logged day and counts days on target', () => {
    const r = buildReport({
      ...base,
      food: [
        { date: '2026-11-28', nutrients: n(1200, 60) },
        { date: '2026-11-28', nutrients: n(800, 40) },
        { date: '2026-11-29', nutrients: n(1500, 70) },
        { date: '2026-11-01', nutrients: n(9000) }, // outside the week
      ],
      water: [
        { date: '2026-11-29', ml: 1500 },
        { date: '2026-11-29', ml: 1000 },
        { date: '2026-11-28', ml: 500 },
      ],
      steps: [
        { id: 'manual1', date: '2026-11-29', steps: 9000 },
        { id: 'device-2026-11-29', date: '2026-11-29', steps: 6000 },
      ],
      weight: [
        { date: '2026-11-29', kg: 79.4 },
        { date: '2026-11-23', kg: 80 },
      ],
      workouts: [{ date: '2026-11-25', durationMin: 30, caloriesEst: 210 }],
      heart: [{ date: '2026-11-29', heartRateAvg: 72, restingHr: 60 }],
    });
    expect(r.calories.avg).toBe(1750);
    expect(r.calories.daysOnTarget).toBe(1); // 2000 is within 10 %, 1500 is not
    expect(r.macros.proteinG).toBe(85);
    expect(r.water.avgMl).toBe(1500);
    expect(r.water.daysOnTarget).toBe(1);
    expect(r.steps.avg).toBe(6000); // same priority as the Steps screen: the health platform wins over a manual entry
    expect(r.burned.avg).toBe(210); // workouts only: no device active calories that week
    expect(r.weight).toMatchObject({ start: 80, end: 79.4, change: -0.6 });
    expect(r.workouts).toEqual({ count: 1, minutes: 30, calories: 210 });
    expect(r.heart).toEqual({ avg: 72, resting: 60 });
    expect(r.streak).toBe(2);
    expect(r.loggedDays).toBe(4);
  });

  it('a daily report covers one day; burned never adds device and workout calories', () => {
    const { from, to } = periodFor('day', '2026-11-29');
    expect([from, to]).toEqual(['2026-11-29', '2026-11-29']);
    const r = buildReport({
      ...base,
      from,
      to,
      kind: 'day',
      workouts: [{ date: '2026-11-29', durationMin: 30, caloriesEst: 200 }],
      heart: [{ date: '2026-11-29', activeKcal: 450 }],
    });
    expect(r.days).toBe(1);
    expect(r.burned.avg).toBe(450);
    expect(r.stress).toEqual({ avg: null, kind: null }); // no HRV: no stress number
  });

  it('a year is grouped by month', () => {
    const { from, to } = periodFor('year', '2026-11-29');
    const r = buildReport({ ...base, kind: 'year', from, to, food: [{ date: '2026-01-10', nutrients: n(1800) }, { date: '2026-01-11', nutrients: n(2200) }] });
    expect(r.calories.series.length).toBeGreaterThanOrEqual(12);
    expect(r.calories.series.find((p) => p.label === '2026-01')!.value).toBe(2000);
  });

  it('periods end on the given day', () => {
    expect(periodFor('week', '2026-11-29')).toEqual({ from: '2026-11-23', to: '2026-11-29' });
    expect(periodFor('month', '2026-11-29')).toEqual({ from: '2026-10-31', to: '2026-11-29' });
  });
});
