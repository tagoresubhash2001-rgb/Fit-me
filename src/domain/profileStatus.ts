/**
 * How complete a profile is, and what is still missing. Used by the profile card to say plainly what FitMe does not
 * know yet and why it matters; nothing here is required to use the app.
 */
export const PROFILE_ITEMS = ['name', 'birth', 'sex', 'height', 'weight', 'activity', 'goal', 'diet', 'country'] as const;
export type ProfileItem = (typeof PROFILE_ITEMS)[number];
/** Without these the calorie and water targets are general ones, not the person's own. */
export const TARGET_ITEMS: ProfileItem[] = ['birth', 'sex', 'height', 'weight'];

export interface ProfileLike {
  name?: string | null;
  birthYear?: number;
  dob?: string;
  sex?: string;
  heightCm?: number;
  weightKg?: number;
  activity?: string;
  goal?: string;
  goals?: string[];
  diet?: string;
  country?: string;
  targetsSource?: string;
}

const has: Record<ProfileItem, (p: ProfileLike) => boolean> = {
  name: (p) => !!p.name?.trim(),
  birth: (p) => !!p.dob || !!p.birthYear,
  sex: (p) => !!p.sex,
  height: (p) => !!p.heightCm,
  weight: (p) => !!p.weightKg,
  activity: (p) => !!p.activity,
  goal: (p) => !!p.goal || !!p.goals?.length,
  diet: (p) => !!p.diet,
  country: (p) => !!p.country,
};

export function profileStatus(p: ProfileLike): { percent: number; missing: ProfileItem[]; personalTargets: boolean } {
  const missing = PROFILE_ITEMS.filter((k) => !has[k](p));
  return {
    percent: Math.round(((PROFILE_ITEMS.length - missing.length) / PROFILE_ITEMS.length) * 100),
    missing,
    // General targets stay until the body details are complete, whatever else is filled in.
    personalTargets: p.targetsSource !== 'general' && TARGET_ITEMS.every((k) => has[k](p)),
  };
}
