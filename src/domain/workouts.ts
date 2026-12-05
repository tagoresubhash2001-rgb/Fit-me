/**
 * Workout calorie estimate: kcal = MET × body weight (kg) × hours (Compendium of Physical Activities).
 * Shown as an estimate in the UI, never as an exact value.
 */
export const MET: Record<string, number> = {
  strength: 5.0,
  cardio: 7.0,
  hiit: 8.0,
  walking: 3.5,
  running: 9.8,
  cycling: 7.5,
  yoga: 2.5,
  stretching: 2.3,
  bodyweight: 3.8,
  indian: 6.0,
  sports: 6.0,
  other: 4.0,
};

export function estimateWorkoutKcal(category: string, minutes: number, weightKg: number): number {
  const met = MET[category] ?? MET.other;
  return Math.round(met * weightKg * (minutes / 60));
}

/**
 * Reference body weight for calorie ESTIMATES when the user has not entered a weight (guest who skipped body
 * details). Same value as the step and route estimates; results are always labelled as estimates.
 */
export const REFERENCE_WEIGHT_KG = 70;

/** Estimated calories for a session with several categories, splitting time by number of sets. */
export function estimateSessionKcal(setsByCategory: Record<string, number>, minutes: number, weightKg: number): number {
  const total = Object.values(setsByCategory).reduce((a, b) => a + b, 0);
  if (!total) return estimateWorkoutKcal('other', minutes, weightKg);
  return Object.entries(setsByCategory).reduce((sum, [cat, n]) => sum + estimateWorkoutKcal(cat, (minutes * n) / total, weightKg), 0);
}

/**
 * Same split by sets, but with each exercise's own MET value from the library (falls back to its category's MET).
 * Still an estimate: MET values describe typical effort, not the user's measured effort.
 */
export function estimateKcalByMet(parts: Array<{ met?: number; category: string; sets: number }>, minutes: number, weightKg: number): number {
  const total = parts.reduce((a, p) => a + p.sets, 0);
  if (!total) return estimateWorkoutKcal('other', minutes, weightKg);
  const kcal = parts.reduce((sum, p) => {
    const met = p.met && p.met > 0 && p.met < 25 ? p.met : (MET[p.category] ?? MET.other);
    return sum + met * weightKg * ((minutes * p.sets) / total / 60);
  }, 0);
  return Math.round(kcal);
}
