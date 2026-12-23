import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { daysBefore, localDate } from '../lib/time';

/**
 * FitMe Points (December 2026). Points are a thank-you for healthy routines; they have no money value and nothing in
 * the app is locked behind them. Rules that keep them honest and humane:
 * - Only this module writes points (Security Rules deny every client write to users/{uid}/points).
 * - Every award has a fixed id (rule + day), so a repeated or parallel claim can never pay twice.
 * - Each rule pays once a day. Nothing pays more for eating less, for more exercise than the goal, or for weight
 *   change, and no points are ever taken away.
 * - A week counts as steady with 5 active days out of 7, so a rest day or a sick day never breaks it.
 * The evidence is the person's own records. They can write those themselves, so points measure routine, not proof;
 * a future reward shop must add its own checks before points can be exchanged for anything of value.
 */
export const POINT_RULES = {
  food_logged: 5,
  water_goal: 5,
  steps_goal: 5,
  sleep_logged: 3,
  workout_done: 5,
  steady_week: 20,
} as const;
export type PointRule = keyof typeof POINT_RULES;
export const STEADY_WEEK_DAYS = 5;

export interface DayFacts {
  foodEntries: number;
  waterMl: number;
  waterTargetMl: number;
  steps: number;
  stepTarget: number;
  sleepLogs: number;
  workouts: number;
}

/** Rules a day has earned. Pure, so it is unit tested without a database. */
export function earnedRules(f: DayFacts): PointRule[] {
  const out: PointRule[] = [];
  if (f.foodEntries > 0) out.push('food_logged');
  if (f.waterTargetMl > 0 && f.waterMl >= f.waterTargetMl) out.push('water_goal');
  if (f.stepTarget > 0 && f.steps >= f.stepTarget) out.push('steps_goal');
  if (f.sleepLogs > 0) out.push('sleep_logged');
  if (f.workouts > 0) out.push('workout_done');
  return out;
}

/** A steady week: at least 5 of the 7 days ending on `date` had any entry. */
export const steadyWeek = (activeDates: Set<string>, date: string) => [0, 1, 2, 3, 4, 5, 6].filter((n) => activeDates.has(daysBefore(date, n))).length >= STEADY_WEEK_DAYS;

/** ISO week key ("2026-W52") of a date, so the weekly award is paid once per calendar week. */
export function weekKey(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return `${d.getUTCFullYear()}-W${String(Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}

const BALANCE = '_balance';
const active = (d: FirebaseFirestore.DocumentData) => d.status !== 'deleted';

/** Reads the person's own records for today and yesterday, awards what is new, and returns the balance. */
export async function claimPoints(db: Firestore, uid: string, nowMs = Date.now()): Promise<{ balance: number; lifetime: number; awarded: Array<{ rule: PointRule; points: number; date: string }> }> {
  const user = db.doc(`users/${uid}`);
  const profile = (await user.get()).data() ?? {};
  const tz = typeof profile.timezone === 'string' && profile.timezone ? profile.timezone : 'UTC';
  const today = localDate(nowMs, tz);
  const from = daysBefore(today, 7);
  const read = async (c: string) => (await user.collection(c).where('date', '>=', from).where('date', '<=', today).get()).docs.map((d) => d.data()).filter(active);
  const [food, water, steps, sleep, workouts] = await Promise.all(['foodLogs', 'waterLogs', 'stepLogs', 'sleepLogs', 'workoutLogs'].map(read));
  const waterTargetMl = Number(profile.waterTargetMl ?? profile.targets?.waterMl ?? 0);
  const stepTarget = Number(profile.stepTarget ?? 8000);
  const on = (rows: FirebaseFirestore.DocumentData[], date: string) => rows.filter((r) => r.date === date);
  const activeDates = new Set([...food, ...water, ...steps, ...sleep, ...workouts].map((r) => String(r.date)));

  const wanted: Array<{ id: string; rule: PointRule; date: string }> = [];
  // Yesterday too: a watch often delivers last night's steps and sleep the next morning.
  for (const date of [today, daysBefore(today, 1)]) {
    const facts: DayFacts = {
      foodEntries: on(food, date).length,
      waterMl: on(water, date).reduce((a, r) => a + (Number(r.ml) || 0), 0),
      waterTargetMl,
      // One count per day, never the sum of several sources.
      steps: Math.max(0, ...on(steps, date).map((r) => Number(r.steps) || 0)),
      stepTarget,
      sleepLogs: on(sleep, date).length,
      workouts: on(workouts, date).length,
    };
    for (const rule of earnedRules(facts)) wanted.push({ id: `${rule}-${date}`, rule, date });
  }
  if (steadyWeek(activeDates, today)) wanted.push({ id: `steady_week-${weekKey(today)}`, rule: 'steady_week', date: today });

  const col = user.collection('points');
  return db.runTransaction(async (tx) => {
    const balanceRef = col.doc(BALANCE);
    const [balanceSnap, ...existing] = await tx.getAll(balanceRef, ...wanted.map((w) => col.doc(w.id)));
    const awarded = wanted.filter((_, i) => !existing[i].exists).map((w) => ({ ...w, points: POINT_RULES[w.rule] }));
    const add = awarded.reduce((a, w) => a + w.points, 0);
    const balance = Number(balanceSnap.get('balance') ?? 0) + add;
    const lifetime = Number(balanceSnap.get('lifetime') ?? 0) + add;
    for (const w of awarded) tx.create(col.doc(w.id), { kind: 'earn', rule: w.rule, points: w.points, date: w.date, createdAt: FieldValue.serverTimestamp() });
    if (add || !balanceSnap.exists) tx.set(balanceRef, { kind: 'balance', balance, lifetime, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { balance, lifetime, awarded: awarded.map(({ rule, points, date }) => ({ rule, points, date })) };
  });
}
