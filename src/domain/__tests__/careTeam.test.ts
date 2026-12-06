import { describe, expect, it } from 'vitest';
import { ageFrom, CARE_SCOPES, canViewClient } from '../careTeam';
import { canOpen, ROLE_SECTIONS } from '../adminRoles';

describe('care team access', () => {
  const a = { nutritionistUid: 'nut1', coachUid: 'coach1' };
  const yes = { nutritionist: { allowed: true }, coach: { allowed: true } };
  it('needs both the assignment and the consent', () => {
    expect(canViewClient('nut1', 'nutritionist', a, yes)).toBe(true);
    expect(canViewClient('nut1', 'nutritionist', a, { nutritionist: { allowed: false } })).toBe(false);
    expect(canViewClient('nut1', 'nutritionist', a, null)).toBe(false);
    expect(canViewClient('nut2', 'nutritionist', a, yes)).toBe(false);
    expect(canViewClient('nut1', 'nutritionist', null, yes)).toBe(false);
  });
  it('consent for one role does not open the other', () => {
    expect(canViewClient('coach1', 'coach', a, { nutritionist: { allowed: true } })).toBe(false);
    expect(canViewClient('nut1', 'coach', { coachUid: 'nut1' }, { nutritionist: { allowed: true } })).toBe(false);
  });
  it('scopes are least privilege', () => {
    expect(CARE_SCOPES.nutritionist).not.toContain('workoutLogs');
    expect(CARE_SCOPES.coach).not.toContain('foodLogs');
    for (const s of [...CARE_SCOPES.nutritionist, ...CARE_SCOPES.coach]) expect(['medications', 'medicationDoses', 'progressPhotos', 'inbox']).not.toContain(s);
  });
  it('care roles open only the clients section; business roles never open it', () => {
    expect(ROLE_SECTIONS.nutritionist).toEqual(['clients']);
    expect(ROLE_SECTIONS.coach).toEqual(['clients']);
    for (const r of ['superAdmin', 'admin', 'finance', 'content', 'support', 'moderator'] as const) expect(canOpen(r, 'clients')).toBe(false);
    expect(canOpen('nutritionist', 'users')).toBe(false);
  });
  it('age from birth date', () => {
    expect(ageFrom('1990-06-15', new Date('2026-06-14T00:00:00Z'))).toBe(35);
    expect(ageFrom('1990-06-15', new Date('2026-06-15T00:00:00Z'))).toBe(36);
    expect(ageFrom('bad')).toBeNull();
  });
});
