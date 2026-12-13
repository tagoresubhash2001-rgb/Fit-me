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
