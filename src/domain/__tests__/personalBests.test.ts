import { describe, it, expect } from 'vitest';
import { epley1rm, personalBests, newBests } from '../personalBests';

describe('estimated one-rep max (Epley)', () => {
  it('matches the formula and rounds to 0.5 kg', () => {
    expect(epley1rm(100, 1)).toBe(100);
    expect(epley1rm(100, 5)).toBe(116.5); // 116.67
    expect(epley1rm(60, 10)).toBe(80);
  });
  it('is not computed outside 1-12 reps or without a weight', () => {
    expect(epley1rm(100, 13)).toBeUndefined();
    expect(epley1rm(undefined, 5)).toBeUndefined();
    expect(epley1rm(100, 0)).toBeUndefined();
    expect(epley1rm(100, 2.5)).toBeUndefined();
  });
});

describe('personal bests from saved workouts', () => {
  const logs = [
    { sets: [{ exerciseId: 'squat', reps: 5, weightKg: 80 }, { exerciseId: 'squat', reps: 12, weightKg: 50 }] },
    { sets: [{ exerciseId: 'squat', reps: 3, weightKg: 90 }, { exerciseId: 'plank', seconds: 75 }] },
    { deleted: true, sets: [{ exerciseId: 'squat', reps: 1, weightKg: 200 }] },
    { sets: [{ exerciseId: 'pushup', reps: 30 }, { exerciseId: 'bad', reps: -5, weightKg: Number.NaN }] },
  ];
  it('takes the best of each kind and skips deleted or invalid entries', () => {
    const pb = personalBests(logs);
    expect(pb.squat).toEqual({ maxWeightKg: 90, maxReps: 12, bestE1rmKg: 99, maxSeconds: undefined });
    expect(pb.plank).toEqual({ maxSeconds: 75 });
    expect(pb.pushup).toEqual({ maxReps: 30 });
    expect(pb.bad).toEqual({});
  });
  it('reports only records a session beats, not first-time exercises', () => {
    const before = personalBests(logs);
    const nb = newBests(before, [
      { exerciseId: 'squat', reps: 2, weightKg: 95 },
      { exerciseId: 'plank', seconds: 60 },
      { exerciseId: 'lunge', reps: 10, weightKg: 20 },
    ]);
    expect(nb).toEqual([
      { exerciseId: 'squat', kind: 'maxWeightKg', value: 95 },
      { exerciseId: 'squat', kind: 'bestE1rmKg', value: 101.5 },
    ]);
  });
});
