import { describe, it, expect } from 'vitest';
import { breathPhaseAt, estimateStress, stressLevel, stressMissingReason, stressSeries, type StressDay } from '../stress';

const days = (hrvs: number[], start = 1): StressDay[] => hrvs.map((h, i) => ({ date: `2026-12-${String(start + i).padStart(2, '0')}`, hrvMs: h }));

describe('stress estimate', () => {
  it('never gives a score without an HRV reading or with fewer than 5 earlier days', () => {
    expect(estimateStress({ date: '2026-12-10' }, days([50, 50, 50, 50, 50]))).toBeNull();
    expect(estimateStress({ date: '2026-12-10', hrvMs: 40 }, days([50, 50, 50, 50]))).toBeNull();
  });
  it('rises when HRV is below the person\'s usual and falls when above', () => {
    const base = days([50, 50, 50, 50, 50]);
    expect(estimateStress({ date: '2026-12-10', hrvMs: 50 }, base)).toBe(50);
    expect(estimateStress({ date: '2026-12-10', hrvMs: 37.5 }, base)).toBe(100);
    expect(estimateStress({ date: '2026-12-10', hrvMs: 62.5 }, base)).toBe(0);
  });
  it('uses only earlier days as the baseline', () => {
    const all = days([50, 50, 50, 50, 50, 20]);
    expect(estimateStress(all[5], all)).toBe(100);
    expect(estimateStress(all[0], all)).toBeNull();
  });
  it('levels', () => {
    expect([stressLevel(10), stressLevel(50), stressLevel(80)]).toEqual(['low', 'moderate', 'high']);
  });
});

describe('stressSeries', () => {
  it('prefers a measured device value and labels the kind of every point', () => {
    const s = stressSeries([...days([50, 50, 50, 50, 50, 40]), { date: '2026-12-07', stressMeasured: 22, stressSource: 'Garmin' }]);
    expect(s.map((p) => p.kind)).toEqual(['estimated', 'measured']);
    expect(s[1]).toMatchObject({ score: 22, level: 'low', source: 'Garmin' });
  });
  it('is empty with no real data, and says why', () => {
    expect(stressSeries([{ date: '2026-12-01', restingHr: 60 }])).toEqual([]);
    expect(stressMissingReason([{ date: '2026-12-01' }])).toBe('noHrv');
    expect(stressMissingReason(days([50, 50]))).toBe('needDays');
  });
});

describe('breathPhaseAt', () => {
  it('walks through the phases of a pattern and skips empty holds', () => {
    expect(breathPhaseAt('box', 0)).toMatchObject({ phase: 'inhale', left: 4, cycle: 0 });
    expect(breathPhaseAt('box', 5)).toMatchObject({ phase: 'hold', left: 3 });
    expect(breathPhaseAt('box', 13)).toMatchObject({ phase: 'holdAfter', left: 3 });
    expect(breathPhaseAt('calm', 4)).toMatchObject({ phase: 'exhale', left: 6 });
    expect(breathPhaseAt('calm', 10)).toMatchObject({ phase: 'inhale', cycle: 1 });
  });
});
