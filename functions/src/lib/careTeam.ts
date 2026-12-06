/**
 * Care team (Phase 9): a nutritionist or fitness coach may see a user's health data only when
 *   1. a super admin or admin assigned them to that user (careAssignments/{uid}, written only by Cloud Functions), and
 *   2. the user said yes for that role (users/{uid}/settings/careConsent, written only by the user), and
 *   3. only the record types listed for that role (least privilege).
 * Every view is written to careAccessLogs by the server. functions/src/lib/careTeam.ts is an exact copy
 * (test: config-mirror).
 */
export type CareRoleKey = 'nutritionist' | 'coach';

/** Record types each care role may read, with the user's consent. */
export const CARE_SCOPES: Record<CareRoleKey, readonly string[]> = {
  nutritionist: ['foodLogs', 'waterLogs', 'weightLogs', 'glucoseLogs', 'mealPlans'],
  coach: ['workoutLogs', 'stepLogs', 'sleepLogs', 'weightLogs', 'fitnessPlans', 'yogaRoutines'],
};

/** Profile fields a care role sees (no contact details, no date of birth: age only). */
export const CARE_PROFILE_FIELDS = ['name', 'sex', 'heightCm', 'weightKg', 'targetWeightKg', 'activity', 'goal', 'goals', 'dietType', 'allergies', 'restrictions', 'country', 'targets'] as const;

export interface CareAssignment {
  nutritionistUid?: string | null;
  coachUid?: string | null;
}
export interface CareConsent {
  nutritionist?: { allowed?: boolean } | null;
  coach?: { allowed?: boolean } | null;
}

/** May this staff member (uid, role) see this client's data? Both the assignment and the consent are needed. */
export function canViewClient(staffUid: string, role: CareRoleKey, assignment: CareAssignment | null | undefined, consent: CareConsent | null | undefined): boolean {
  const assigned = role === 'nutritionist' ? assignment?.nutritionistUid : assignment?.coachUid;
  return !!staffUid && assigned === staffUid && consent?.[role]?.allowed === true;
}

/** Whole years between a YYYY-MM-DD birth date and today (so staff see an age, never the date). */
export function ageFrom(dob: unknown, today = new Date()): number | null {
  if (typeof dob !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d)) age--;
  return age >= 0 && age < 130 ? age : null;
}
