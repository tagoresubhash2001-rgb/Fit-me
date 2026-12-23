import { describe, expect, it } from 'vitest';
import { profileStatus } from '../profileStatus';

const full = { name: 'Ravi', dob: '1994-02-15', sex: 'male', heightCm: 175, weightKg: 72, activity: 'moderate', goal: 'maintain', diet: 'veg', country: 'IN', targetsSource: 'personal' };

describe('profile completeness', () => {
  it('a complete profile is 100 % with personal targets', () => {
    expect(profileStatus(full)).toEqual({ percent: 100, missing: [], personalTargets: true });
  });
  it('an older profile with only a birth year still counts', () => {
    expect(profileStatus({ ...full, dob: undefined, birthYear: 1994 }).missing).toEqual([]);
  });
  it('a guest who skipped onboarding sees what is missing and that the targets are general', () => {
    const s = profileStatus({ activity: 'light', country: 'IN', targetsSource: 'general' });
    expect(s.missing).toEqual(['name', 'birth', 'sex', 'height', 'weight', 'goal', 'diet']);
    expect(s.percent).toBe(22);
    expect(s.personalTargets).toBe(false);
  });
  it('several goals count as a goal; a blank name does not count as a name', () => {
    expect(profileStatus({ ...full, goal: undefined, goals: ['lose'] }).missing).toEqual([]);
    expect(profileStatus({ ...full, name: '  ' }).missing).toEqual(['name']);
  });
});
