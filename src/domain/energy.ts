/**
 * Calories burned through activity for one day, never counted twice (December 2026).
 *
 * The watch's active calories (Health Connect / Apple Health "active energy") already include the energy of workouts
 * the watch recorded, and a workout logged by hand may be the same session. So the two are never added: the day's
 * value is the larger of the device's active calories and the sum of logged workouts.
 */
export function burnedFor(deviceActiveKcal: number | null | undefined, workoutKcal: number[]): { kcal: number; source: 'device' | 'workouts' | null } {
  const workouts = Math.round(workoutKcal.reduce((a, k) => a + (Number.isFinite(k) && k > 0 ? k : 0), 0));
  const device = deviceActiveKcal && deviceActiveKcal > 0 ? Math.round(deviceActiveKcal) : 0;
  if (!device && !workouts) return { kcal: 0, source: null };
  return device >= workouts ? { kcal: device, source: 'device' } : { kcal: workouts, source: 'workouts' };
}

/** Device active calories for a date from healthDaily rows (device- or cloud- summaries): the larger if both exist. */
export function deviceActiveFor(rows: Array<{ date: string; activeKcal?: number }>, date: string): number | null {
  const vals = rows.filter((r) => r.date === date && r.activeKcal && r.activeKcal > 0).map((r) => r.activeKcal!);
  return vals.length ? Math.max(...vals) : null;
}

/**
 * Calories left for the day (December 2026), the one rule for Home and Food. The calorie target already includes the
 * person's activity level (BMR × activity factor, see domain/calculators), so calories burned through activity are
 * shown for information and never added on top: adding them would count the same activity twice.
 */
export function caloriesLeft(targetKcal: number, eatenKcal: number): number {
  return Math.round((Number.isFinite(targetKcal) ? targetKcal : 0) - (Number.isFinite(eatenKcal) ? eatenKcal : 0));
}

/**
 * Daily activity energy goal for the inner calorie ring, from the person's own targets. A goal is never invented:
 * null when the targets are general ones (no BMR / TDEE) or the numbers do not make sense.
 * - A watch reports all energy above rest, so with watch data the goal is daily use minus resting use.
 * - Without a watch only logged workouts are counted, so the goal is the part above a sedentary day
 *   (daily use minus 1.2 x resting). Comparing workouts with the whole-day figure would leave the ring
 *   almost empty every day, which is wrong and discouraging.
 */
export function activeEnergyGoal(targets: { bmr?: number; tdee?: number } | null | undefined, source: 'device' | 'workouts' | null = 'device'): number | null {
  const bmr = targets?.bmr;
  const tdee = targets?.tdee;
  if (!bmr || !tdee || !(tdee > bmr)) return null;
  const goal = Math.round((tdee - bmr * (source === 'device' ? 1 : 1.2)) / 10) * 10;
  return goal >= 50 && goal <= 3000 ? goal : null;
}
