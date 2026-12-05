/**
 * Smart reminders (PRD module 15, owner decisions of 29 Nov 2026): free for everyone at launch (tier set in the
 * admin feature tiers), smart defaults from the onboarding profile, every category editable and switchable,
 * quiet hours and a master switch. Settings live in users/{uid}/settings/notifications so they follow the
 * user to every device. Reminders are scheduled ON THE DEVICE only (src/data/reminders.ts); Cloud Functions
 * never send these categories, so a reminder can never arrive twice.
 *
 * Pure logic: no Firebase, no Capacitor. Times are local minutes since midnight in the user's IANA time zone;
 * instants are computed for that zone, so a time-zone change moves every reminder to the new local time.
 */
import { dosesForDay, needsRefill, type DoseEvent, type Medication } from './medication';
import { addDays, localDate, localMinutes, weekday } from './dates';

export const REMINDER_CATEGORIES = ['water', 'breakfast', 'lunch', 'snacks', 'dinner', 'workout', 'sleep', 'weighIn', 'planner', 'summary', 'walk', 'yoga', 'glucose', 'medication'] as const;
export type ReminderCategory = (typeof REMINDER_CATEGORIES)[number];
export const MEAL_REMINDERS = ['breakfast', 'lunch', 'snacks', 'dinner'] as const;

export interface TimedReminder {
  on: boolean;
  time: number;
}
export interface ReminderSettings {
  version: 1;
  /** Master switch. */
  enabled: boolean;
  /** Quiet hours (local minutes). Equal values mean "no quiet hours". */
  quietStart: number;
  quietEnd: number;
  water: { on: boolean; everyMin: number; from: number; to: number };
  breakfast: TimedReminder;
  lunch: TimedReminder;
  snacks: TimedReminder;
  dinner: TimedReminder;
  /** Planned workouts remind at their own time; on other days at `time` on `days` (0 = Sunday). */
  workout: TimedReminder & { days: number[] };
  /** Bedtime wind-down, minutes before the sleep time. */
  sleep: { on: boolean; minutesBefore: number };
  weighIn: TimedReminder & { weekday: number };
  /** Planner tasks remind at the task's time, minus `leadMin`. */
  planner: { on: boolean; leadMin: number };
  summary: TimedReminder;
  /** Afternoon walk nudge (phase 5). Off by default; skipped once today's step goal is reached. */
  walk: TimedReminder;
  /** Yoga practice nudge on chosen days (0 = Sunday). Off by default. */
  yoga: TimedReminder & { days: number[] };
  /** Glucose check reminder at the user's times (e.g. fasting and after dinner). Off by default. */
  glucose: { on: boolean; times: number[] };
  /** Medicine reminders at each medicine's own times. Medicines also have their own switch. */
  medication: { on: boolean };
  /** Default glass for "Add water" on the notification. */
  glassMl: number;
  /** Daily live notification (steps and calories left) outside workouts. The workout one is always shown. */
  liveDaily: boolean;
  /** True once the user changed something: later profile changes no longer overwrite their times. */
  customised: boolean;
}

/** The profile fields the defaults are built from. */
export interface ReminderProfile {
  wakeMinutes: number;
  sleepStartMinutes: number;
  workStartMinutes: number | null;
  workEndMinutes: number | null;
  weekStart: 0 | 1 | 6;
}

const DAY = 1440;
const wrap = (m: number) => ((Math.round(m) % DAY) + DAY) % DAY;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Minutes after wake, measured forward around midnight (night-shift friendly). */
const sinceWake = (m: number, wake: number) => (m - wake + DAY) % DAY;

/**
 * Smart defaults from the onboarding profile:
 * - water every 2 hours from 30 min after waking to 1 hour before sleep;
 * - breakfast 1 hour after waking; lunch at 13:00, or the middle of the work day; snack mid-afternoon;
 *   dinner 3 hours before sleep (between 19:00 and 21:30 for a usual day);
 * - workout 1 hour after work ends (or 2 hours after waking) on Monday, Wednesday and Friday;
 * - bedtime 30 minutes before the sleep time; weigh-in weekly on the first day of the week, 15 min after waking;
 * - daily summary 90 minutes before sleep; quiet hours from the sleep time to the wake time.
 */
export function defaultReminderSettings(p: ReminderProfile): ReminderSettings {
  const wake = wrap(p.wakeMinutes);
  const sleep = wrap(p.sleepStartMinutes);
  const awake = sinceWake(sleep, wake) || DAY; // minutes awake in a day
  const dayShift = wake >= 240 && wake <= 660; // wakes between 04:00 and 11:00
  const hasWork = p.workStartMinutes !== null && p.workEndMinutes !== null;
  const lunch = hasWork && dayShift ? clamp(wrap((p.workStartMinutes! + p.workEndMinutes!) / 2), 720, 840) : dayShift ? 780 : wrap(wake + awake * 0.45);
  const dinner = dayShift ? clamp(wrap(sleep - 180), 1140, 1290) : wrap(sleep - 180);
  return {
    version: 1,
    enabled: true,
    quietStart: sleep,
    quietEnd: wake,
    water: { on: true, everyMin: 120, from: wrap(wake + 30), to: wrap(sleep - 60) },
    breakfast: { on: true, time: wrap(wake + 60) },
    lunch: { on: true, time: lunch },
    snacks: { on: true, time: dayShift ? clamp(wrap(lunch + 210), 960, 1050) : wrap(wake + awake * 0.7) },
    dinner: { on: true, time: dinner },
    workout: { on: true, time: hasWork ? wrap(p.workEndMinutes! + 60) : wrap(wake + 120), days: [1, 3, 5] },
    sleep: { on: true, minutesBefore: 30 },
    weighIn: { on: true, time: wrap(wake + 15), weekday: p.weekStart === 6 ? 6 : p.weekStart },
    planner: { on: true, leadMin: 0 },
    summary: { on: true, time: wrap(sleep - 90) },
    walk: { on: false, time: wrap(wake + awake * 0.6) },
    yoga: { on: false, time: wrap(wake + 30), days: [1, 3, 5] },
    glucose: { on: false, times: [wrap(wake + 15)] },
    medication: { on: true },
    glassMl: 250,
    liveDaily: false,
    customised: false,
  };
}

/** Stored settings merged over defaults (older or partial documents never break scheduling). */
export function resolveReminderSettings(stored: Partial<ReminderSettings> | null | undefined, p: ReminderProfile): ReminderSettings {
  const d = defaultReminderSettings(p);
  if (!stored) return d;
  const out = { ...d } as ReminderSettings;
  for (const k of Object.keys(d) as (keyof ReminderSettings)[]) {
    const v = stored[k];
    if (v === undefined || v === null) continue;
    const base = d[k];
    (out as unknown as Record<string, unknown>)[k] = typeof base === 'object' && !Array.isArray(base) ? { ...(base as object), ...(v as object) } : v;
  }
  return out;
}

/** True when `m` (local minutes) falls inside quiet hours. */
export function inQuietHours(m: number, s: Pick<ReminderSettings, 'quietStart' | 'quietEnd'>): boolean {
  const { quietStart: a, quietEnd: b } = s;
  if (a === b) return false;
  return a < b ? m >= a && m < b : m >= a || m < b;
}

/** UTC offset (ms) of a time zone at an instant. */
function tzOffset(ms: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second')) - Math.floor(ms / 1000) * 1000;
}

/** The instant of a local date and time in a time zone (handles daylight-saving changes). */
export function zonedInstant(date: string, minutes: number, tz: string): number {
  const [y, mo, d] = date.split('-').map(Number);
  const wall = Date.UTC(y, mo - 1, d, 0, minutes);
  let t = wall - tzOffset(wall, tz);
  t = wall - tzOffset(t, tz);
  return t;
}

/** A planner item the scheduler can remind about. */
export interface PlannedItem {
  id: string;
  date: string;
  timeMinutes: number | null;
  title: string;
  kind: string;
  status: string;
}

export interface PlannedReminder {
  /** Stable 31-bit id (same reminder, same id) so rescheduling replaces rather than duplicates. */
  id: number;
  key: string;
  category: ReminderCategory;
  at: number;
  date: string;
  minutes: number;
  /** Translation keys and values; the data layer turns them into text in the user's language. */
  title: string;
  body: string;
  params: Record<string, string | number>;
  route: string;
  actions: 'water' | 'planner' | null;
  extra: Record<string, string>;
}

export interface PlanContext {
  nowMs: number;
  tz: string;
  /** Days to schedule ahead (the app reschedules whenever it opens). */
  days?: number;
  waterTodayMl: number;
  waterTargetMl: number;
  /** Today's steps and goal: the walk nudge is skipped once the goal is met. */
  stepsToday?: number;
  stepGoal?: number;
  /** Medicines with reminders on, and the dose answers already recorded (taken / skipped / snoozed). */
  medications?: Medication[];
  doses?: DoseEvent[];
  sleepStartMinutes: number;
  planned: PlannedItem[];
}

export function reminderId(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 1) || 1;
}

/**
 * Every reminder for the next `days` days, in time order. Skips reminders in the past, in quiet hours or with the
 * category switched off; skips today's remaining water reminders once today's water target is reached.
 */
export function planReminders(s: ReminderSettings, ctx: PlanContext): PlannedReminder[] {
  if (!s.enabled) return [];
  const out: PlannedReminder[] = [];
  const today = localDate(ctx.nowMs, ctx.tz);
  const days = ctx.days ?? 7;
  const add = (category: ReminderCategory, date: string, minutes: number, rest: Partial<PlannedReminder> & { title: string; body: string; route: string }, slot = '', always = false) => {
    const m = wrap(minutes);
    // Medicine times are the prescriber's: they ring even in quiet hours.
    if (!always && inQuietHours(m, s)) return;
    const at = zonedInstant(date, m, ctx.tz);
    if (at <= ctx.nowMs + 30_000) return;
    const key = `${category}:${date}:${slot || m}`;
    out.push({ id: reminderId(key), key, category, at, date, minutes: m, params: {}, actions: null, extra: {}, ...rest });
  };

  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const wd = weekday(date);

    if (s.water.on && !(date === today && ctx.waterTodayMl >= ctx.waterTargetMl)) {
      const span = (s.water.to - s.water.from + DAY) % DAY;
      const every = clamp(s.water.everyMin, 30, 480);
      for (let k = 0; k * every <= span; k++)
        add('water', date, s.water.from + k * every, { title: 'reminders.n.waterTitle', body: 'reminders.n.waterBody', params: { ml: s.glassMl }, route: '/health/water', actions: 'water', extra: { ml: String(s.glassMl) } }, String(k));
    }
    for (const meal of MEAL_REMINDERS) {
      const r = s[meal];
      if (r.on) add(meal, date, r.time, { title: `reminders.n.${meal}Title`, body: 'reminders.n.mealBody', route: `/food?slot=${meal === 'snacks' ? 'evening_snack' : meal}` });
    }
    const workouts = ctx.planned.filter((p) => p.date === date && p.kind === 'workout' && p.status === 'planned' && p.timeMinutes !== null);
    if (s.workout.on) {
      if (workouts.length) for (const w of workouts) add('workout', date, w.timeMinutes!, { title: 'reminders.n.workoutTitle', body: 'reminders.n.plannedBody', params: { name: w.title }, route: '/workouts', extra: { scheduleId: w.id } }, w.id);
      else if (s.workout.days.includes(wd)) add('workout', date, s.workout.time, { title: 'reminders.n.workoutTitle', body: 'reminders.n.workoutBody', route: '/workouts' });
    }
    if (s.sleep.on) add('sleep', date, ctx.sleepStartMinutes - clamp(s.sleep.minutesBefore, 0, 180), { title: 'reminders.n.sleepTitle', body: 'reminders.n.sleepBody', route: '/health/sleep' });
    if (s.weighIn.on && wd === s.weighIn.weekday) add('weighIn', date, s.weighIn.time, { title: 'reminders.n.weighInTitle', body: 'reminders.n.weighInBody', route: '/health/weight' });
    if (s.planner.on)
      for (const p of ctx.planned)
        if (p.date === date && p.status === 'planned' && p.timeMinutes !== null && p.kind !== 'workout')
          add('planner', date, p.timeMinutes - clamp(s.planner.leadMin, 0, 120), { title: 'reminders.n.plannerTitle', body: 'reminders.n.plannedBody', params: { name: p.title }, route: '/planner', actions: 'planner', extra: { scheduleId: p.id } }, p.id);
    if (s.walk.on && !(date === today && ctx.stepGoal && (ctx.stepsToday ?? 0) >= ctx.stepGoal))
      add('walk', date, s.walk.time, { title: 'reminders.n.walkTitle', body: 'reminders.n.walkBody', route: '/health/steps' });
    if (s.yoga.on && s.yoga.days.includes(wd)) add('yoga', date, s.yoga.time, { title: 'reminders.n.yogaTitle', body: 'reminders.n.yogaBody', route: '/yoga' });
    if (s.glucose.on) for (const gm of s.glucose.times.slice(0, 6)) add('glucose', date, gm, { title: 'reminders.n.glucoseTitle', body: 'reminders.n.glucoseBody', route: '/glucose' }, `g${gm}`);
    if (s.medication.on && ctx.medications?.length) {
      for (const d of dosesForDay(ctx.medications.filter((x) => x.reminders), date)) {
        const answered = ctx.doses?.find((e) => e.id === d.id && e.status !== 'deleted');
        if (answered && answered.outcome !== 'snoozed') continue;
        // One key per medicine and time: rescheduling replaces, never duplicates.
        const params = { name: d.med.name, dosage: d.med.dosage };
        if (answered?.outcome === 'snoozed' && answered.snoozeUntil && answered.snoozeUntil > ctx.nowMs) {
          const sm = Math.floor(localMinutes(answered.snoozeUntil, ctx.tz));
          add('medication', localDate(answered.snoozeUntil, ctx.tz), sm, { title: 'reminders.n.medTitle', body: 'reminders.n.medBody', params, route: '/medicines', extra: { doseId: d.id } }, `snooze:${d.id}`, true);
        } else add('medication', date, d.slot, { title: 'reminders.n.medTitle', body: 'reminders.n.medBody', params, route: '/medicines', extra: { doseId: d.id } }, d.id, true);
      }
      // Refill: once a day at 10:00 while a medicine is running low.
      for (const m of ctx.medications)
        if (m.reminders && needsRefill(m)) add('medication', date, 600, { title: 'reminders.n.refillTitle', body: 'reminders.n.refillBody', params: { name: m.name }, route: '/medicines' }, `refill:${m.id}`);
    }
    if (s.summary.on) add('summary', date, s.summary.time, { title: 'reminders.n.summaryTitle', body: 'reminders.n.summaryBody', route: '/' });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Next local time a reminder would fire (for the settings screen), or null when nothing is scheduled. */
export function nextReminder(list: PlannedReminder[], category: ReminderCategory): PlannedReminder | null {
  return list.find((r) => r.category === category) ?? null;
}

export const minutesNow = (nowMs: number, tz: string) => localMinutes(nowMs, tz);
