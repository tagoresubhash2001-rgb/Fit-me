/**
 * Rules-based personal fitness plan (Phase 7 D). From the user's goal, level, age, equipment, free days, minutes per
 * session and the health limits THEY entered, it builds a weekly or 4-week plan of walking, running, cycling,
 * strength, interval and yoga sessions, with the day's calorie and protein targets from the profile.
 *
 * Safety first: health limits are applied BEFORE anything is suggested, and can only make the plan gentler. Plans
 * never override medical restrictions or clinician instructions: a clinician note is shown above the plan and every
 * limit adds a "check with your doctor" notice. No diagnosis, no medication advice.
 */
import { YOGA_SEQUENCES, recommendedSequences, type SafetyFlag, type YogaLevel } from './yoga';
import { addDays, weekday } from './dates';

export type FitnessGoal = 'lose' | 'gain' | 'muscle' | 'fitness' | 'endurance' | 'flexibility' | 'healthy' | 'diabetes';
export const FITNESS_GOALS: FitnessGoal[] = ['lose', 'gain', 'muscle', 'fitness', 'endurance', 'flexibility', 'healthy', 'diabetes'];

export type SessionKind = 'walk' | 'run' | 'cycle' | 'strength' | 'intervals' | 'yoga' | 'rest';
export type Intensity = 'easy' | 'moderate' | 'hard';

export interface PlanSession {
  kind: SessionKind;
  minutes: number;
  intensity: Intensity;
  /** Timer preset (src/domain/timer.ts) or yoga sequence id that opens the session. */
  ref?: string;
  /** i18n key suffix for the session focus (e.g. "fullBody", "afterMeals"). */
  focus?: string;
}
export interface FitnessDay {
  date: string;
  sessions: PlanSession[];
}
export interface FitnessPrefs {
  goal: FitnessGoal;
  experience: YogaLevel;
  age: number | null;
  equipment: 'none' | 'home_basic' | 'gym';
  /** Weekdays (0 = Sunday) the user can train. */
  days: number[];
  minutes: number;
  flags: SafetyFlag[];
  clinicianNote: string;
  weeks: 1 | 4;
  start: string;
}
export interface FitnessPlanResult {
  days: FitnessDay[];
  /** Kinds removed by the safety filter, shown to the user with the reason. */
  removed: SessionKind[];
  /** Notices to show above the plan (i18n key suffixes). */
  notices: string[];
}

/** Session kinds each health limit rules out. Walking and gentle yoga stay; the user's doctor has the last word. */
const LIMIT_BLOCKS: Record<SafetyFlag, SessionKind[]> = {
  pregnancy: ['run', 'intervals'],
  highBp: ['intervals'],
  heart: ['run', 'intervals'],
  back: ['intervals'],
  knee: ['run', 'intervals'],
  neck: [],
  eyes: ['intervals'],
  recentSurgery: ['run', 'cycle', 'strength', 'intervals'],
  hernia: ['strength', 'intervals'],
  epilepsy: ['cycle'],
  balance: ['run', 'cycle'],
};
/** Limits that keep every session at easy effort. */
const EASY_ONLY: SafetyFlag[] = ['pregnancy', 'heart', 'recentSurgery', 'highBp'];

export function blockedKinds(p: Pick<FitnessPrefs, 'flags' | 'age' | 'experience'>): SessionKind[] {
  const set = new Set<SessionKind>();
  for (const f of p.flags) for (const k of LIMIT_BLOCKS[f] ?? []) set.add(k);
  if ((p.age ?? 0) >= 65) set.add('intervals');
  if (p.experience === 'beginner') set.add('intervals');
  return [...set];
}

/** Weekly template per goal: what each training day is, in order. Walks fill the other days. */
const TEMPLATE: Record<FitnessGoal, SessionKind[]> = {
  lose: ['walk', 'strength', 'intervals', 'walk', 'strength', 'yoga'],
  gain: ['strength', 'walk', 'strength', 'yoga', 'strength'],
  muscle: ['strength', 'strength', 'walk', 'strength', 'strength', 'yoga'],
  fitness: ['run', 'strength', 'yoga', 'cycle', 'strength', 'walk'],
  endurance: ['run', 'cycle', 'strength', 'run', 'yoga', 'run'],
  flexibility: ['yoga', 'walk', 'yoga', 'strength', 'yoga', 'yoga'],
  healthy: ['walk', 'yoga', 'strength', 'walk', 'yoga', 'walk'],
  // Diabetes lifestyle tracking: regular walking (also short walks after meals), strength 2-3 days, no more than two
  // days in a row without activity (general activity guidance; the user's own care plan comes first).
  diabetes: ['walk', 'strength', 'walk', 'yoga', 'strength', 'walk'],
};

const SESSIONS_PER_WEEK: Record<YogaLevel, number> = { beginner: 3, intermediate: 4, advanced: 5 };

const FALLBACK: Record<SessionKind, SessionKind[]> = {
  run: ['cycle', 'walk'],
  cycle: ['walk'],
  intervals: ['walk'],
  strength: ['yoga', 'walk'],
  yoga: ['walk'],
  walk: ['yoga'],
  rest: [],
};

function safeKind(k: SessionKind, blocked: SessionKind[]): SessionKind {
  if (!blocked.includes(k)) return k;
  for (const f of FALLBACK[k]) if (!blocked.includes(f)) return f;
  return 'rest';
}

function yogaFor(p: FitnessPrefs, i: number): string | undefined {
  const rec = recommendedSequences({ experience: p.experience, flags: p.flags });
  const list = rec.length ? rec : YOGA_SEQUENCES.filter((s) => s.id === 'breathing-basics');
  return list[i % list.length]?.id;
}

const TIMER_REF: Partial<Record<SessionKind, Record<Intensity, string>>> = {
  walk: { easy: 'walk-30', moderate: 'walk-30', hard: 'brisk-walk-intervals' },
  run: { easy: 'run-walk-1-1', moderate: 'run-walk-1-1', hard: 'run-20' },
  cycle: { easy: 'cycle-intervals', moderate: 'cycle-intervals', hard: 'cycle-intervals' },
  intervals: { easy: 'hiit-20-10', moderate: 'hiit-20-10', hard: 'hiit-40-20' },
  strength: { easy: 'sets-5x-90', moderate: 'sets-5x-90', hard: 'sets-5x-90' },
};

/** Weekly minutes factor: build up for 3 weeks, then an easier week. */
export const WEEK_FACTOR = [1, 1.15, 1.3, 0.85];
const round5 = (n: number) => Math.max(10, Math.round(n / 5) * 5);

const STRENGTH_FOCUS = ['fullBody', 'lowerBody', 'upperBody', 'core'];

export function buildFitnessPlan(p: FitnessPrefs): FitnessPlanResult {
  const blocked = blockedKinds(p);
  const easyOnly = p.flags.some((f) => EASY_ONLY.includes(f));
  const base: Intensity = easyOnly || p.experience === 'beginner' ? 'easy' : p.experience === 'intermediate' ? 'moderate' : 'hard';
  const free = [...new Set(p.days)].filter((d) => d >= 0 && d <= 6);
  const perWeek = Math.min(free.length, SESSIONS_PER_WEEK[p.experience] + (p.goal === 'muscle' || p.goal === 'endurance' ? 1 : 0));
  const template = TEMPLATE[p.goal];
  const removed = new Set<SessionKind>();
  const days: FitnessDay[] = [];
  let strengthN = 0;
  let yogaN = 0;
  let restStreak = 0;
  const total = p.weeks * 7;
  for (let i = 0; i < total; i++) {
    const date = addDays(p.start, i);
    const week = Math.floor(i / 7);
    const factor = p.weeks === 4 ? WEEK_FACTOR[week] : 1;
    const wd = weekday(date);
    // Training days: the first `perWeek` free weekdays, counted from the start of the week.
    const rank = free.sort((a, b) => a - b).indexOf(wd);
    const sessions: PlanSession[] = [];
    if (rank >= 0 && rank < perWeek) {
      const want = template[rank % template.length];
      const kind = safeKind(want, blocked);
      if (kind !== want) removed.add(want);
      if (kind !== 'rest') {
        const intensity: Intensity = kind === 'yoga' || kind === 'walk' ? (base === 'hard' ? 'moderate' : base) : base;
        const s: PlanSession = { kind, minutes: round5(p.minutes * factor), intensity };
        if (kind === 'yoga') s.ref = yogaFor(p, yogaN++);
        else s.ref = TIMER_REF[kind]?.[intensity];
        if (kind === 'strength') s.focus = STRENGTH_FOCUS[strengthN++ % STRENGTH_FOCUS.length];
        sessions.push(s);
      }
    }
    // Daily walk for goals that need it; and never more than two days in a row without activity.
    const walkDaily = p.goal === 'lose' || p.goal === 'diabetes' || p.goal === 'healthy';
    if (!sessions.length && (walkDaily || restStreak >= 2) && !blocked.includes('walk')) {
      sessions.push({ kind: 'walk', minutes: round5(Math.min(30, p.minutes) * factor), intensity: 'easy', ref: 'walk-30' });
    }
    if (p.goal === 'diabetes' && !blocked.includes('walk')) sessions.push({ kind: 'walk', minutes: 10, intensity: 'easy', focus: 'afterMeals' });
    restStreak = sessions.length ? 0 : restStreak + 1;
    days.push({ date, sessions });
  }
  const notices: string[] = [];
  if (p.clinicianNote.trim()) notices.push('clinician');
  if (p.flags.length) notices.push('limits');
  if (easyOnly) notices.push('easyOnly');
  if ((p.age ?? 0) >= 65) notices.push('olderAdult');
  if (p.goal === 'diabetes') notices.push('diabetes');
  return { days, removed: [...removed], notices };
}

/** Total planned minutes per week (for the summary). */
export function weeklyMinutes(days: FitnessDay[]): number[] {
  const out: number[] = [];
  days.forEach((d, i) => {
    const w = Math.floor(i / 7);
    out[w] = (out[w] ?? 0) + d.sessions.reduce((a, s) => a + s.minutes, 0);
  });
  return out;
}
