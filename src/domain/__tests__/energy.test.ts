import { describe, it, expect } from 'vitest';
import { burnedFor, deviceActiveFor } from '../energy';

describe('burnedFor', () => {
  it('never adds device active calories and workouts together', () => {
    expect(burnedFor(400, [250])).toEqual({ kcal: 400, source: 'device' });
    expect(burnedFor(100, [250, 80])).toEqual({ kcal: 330, source: 'workouts' });
  });
  it('works with only one source, or none', () => {
    expect(burnedFor(null, [120])).toEqual({ kcal: 120, source: 'workouts' });
    expect(burnedFor(310, [])).toEqual({ kcal: 310, source: 'device' });
    expect(burnedFor(undefined, [])).toEqual({ kcal: 0, source: null });
  });
});

describe('deviceActiveFor', () => {
  it('takes the larger of the phone platform and cloud summaries for the day', () => {
    expect(deviceActiveFor([{ date: 'd', activeKcal: 300 }, { date: 'd', activeKcal: 350 }, { date: 'e', activeKcal: 900 }], 'd')).toBe(350);
    expect(deviceActiveFor([], 'd')).toBeNull();
  });
});

describe('calories left (one rule for Home and Food)', () => {
  it('is the target minus what was eaten; burned calories are not added on top', async () => {
    const { caloriesLeft } = await import('../energy');
    expect(caloriesLeft(2000, 1500)).toBe(500);
    expect(caloriesLeft(2000, 2300)).toBe(-300);
    expect(caloriesLeft(2000, NaN)).toBe(2000);
  });
});
