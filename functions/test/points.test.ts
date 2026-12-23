import { describe, expect, it } from 'vitest';
import { earnedRules, POINT_RULES, steadyWeek, weekKey, type DayFacts } from '../src/member/points';

const none: DayFacts = { foodEntries: 0, waterMl: 0, waterTargetMl: 2500, steps: 0, stepTarget: 8000, sleepLogs: 0, workouts: 0 };

describe('FitMe Points rules', () => {
  it('an empty day earns nothing', () => expect(earnedRules(none)).toEqual([]));
  it('each routine pays once, however much was logged', () => {
    expect(earnedRules({ ...none, foodEntries: 1 })).toEqual(['food_logged']);
    expect(earnedRules({ ...none, foodEntries: 12 })).toEqual(['food_logged']);
    expect(earnedRules({ ...none, workouts: 4 })).toEqual(['workout_done']);
  });
  it('goals pay when reached, not before, and no more for going far beyond', () => {
    expect(earnedRules({ ...none, waterMl: 2499 })).toEqual([]);
    expect(earnedRules({ ...none, waterMl: 2500 })).toEqual(['water_goal']);
    expect(earnedRules({ ...none, steps: 7999 })).toEqual([]);
    expect(earnedRules({ ...none, steps: 40000 })).toEqual(['steps_goal']);
  });
  it('a missing goal never pays', () => {
    expect(earnedRules({ ...none, waterTargetMl: 0, waterMl: 3000, stepTarget: 0, steps: 9000 })).toEqual([]);
  });
  it('no rule rewards eating less, losing weight or extra exercise', () => {
    expect(Object.keys(POINT_RULES).sort()).toEqual(['food_logged', 'sleep_logged', 'steady_week', 'steps_goal', 'water_goal', 'workout_done']);
    expect(Object.values(POINT_RULES).every((p) => p > 0)).toBe(true);
  });
  it('a steady week allows two rest days', () => {
    const days = (n: number[]) => new Set(n.map((d) => `2026-12-${String(d).padStart(2, '0')}`));
    expect(steadyWeek(days([17, 18, 19, 20, 21]), '2026-12-23')).toBe(true);
    expect(steadyWeek(days([17, 19, 21, 23]), '2026-12-23')).toBe(false);
    expect(steadyWeek(days([10, 11, 12, 13, 14, 15, 16]), '2026-12-23')).toBe(false);
  });
  it('the week key changes on Monday and is right at the turn of the year', () => {
    expect(weekKey('2026-12-27')).toBe('2026-W52');
    expect(weekKey('2026-12-28')).toBe('2026-W53');
    expect(weekKey('2027-01-03')).toBe('2026-W53');
    expect(weekKey('2027-01-04')).toBe('2027-W01');
  });
});
