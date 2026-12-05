/**
 * Yoga catalogue (Phase 4). Structure only: every user-facing text (English name, steps, breathing, safety, guided
 * meditation lines) lives in the translation files under `yoga.items.<id>` and `yoga.sequences.<id>`. Sanskrit names
 * are proper names and stay here. See docs/FITME_YOGA_CATALOGUE.md.
 *
 * Safety: items marked `caution` (advanced breathing, harder poses) show a warning that must be accepted before a
 * session starts, and sequences containing them are never recommended to beginners or to anyone whose safety check
 * lists a matching condition. FitMe does not diagnose; the safety check is the user's own answers.
 */
import { blocks, type TimerRun } from './timer';

export type YogaLevel = 'beginner' | 'intermediate' | 'advanced';
export type YogaKind = 'asana' | 'breathing' | 'meditation';
export const YOGA_CATEGORIES = [
  'beginner',
  'intermediate',
  'advanced',
  'morning',
  'evening',
  'weight',
  'flexibility',
  'relaxation',
  'meditation',
  'breathing',
  'chair',
  'senior',
] as const;
export type YogaCategory = (typeof YOGA_CATEGORIES)[number];

/** Answers in the user's yoga safety check (settings/yogaSafety). */
export const SAFETY_FLAGS = ['pregnancy', 'highBp', 'heart', 'back', 'knee', 'neck', 'eyes', 'recentSurgery', 'hernia', 'epilepsy', 'balance'] as const;
export type SafetyFlag = (typeof SAFETY_FLAGS)[number];

export interface YogaItem {
  id: string;
  sanskrit?: string;
  kind: YogaKind;
  level: YogaLevel;
  /** Suggested hold in seconds (per side when `sides`). */
  holdSec: number;
  sides?: boolean;
  /** Shows a safety warning and is never auto-recommended to beginners or users with a matching flag. */
  caution?: boolean;
  /** Conditions for which this item should be skipped or done only with a teacher or doctor's approval. */
  avoidIf: SafetyFlag[];
  /** Typical effort for calorie estimates (Compendium of Physical Activities). */
  met: number;
  /** Guided meditation / breathing: number of spoken guidance lines (`yoga.items.<id>.guide.0..n-1`). */
  guideLines?: number;
}

const A = (id: string, sanskrit: string, level: YogaLevel, holdSec: number, avoidIf: SafetyFlag[], extra: Partial<YogaItem> = {}): YogaItem => ({
  id,
  sanskrit,
  kind: 'asana',
  level,
  holdSec,
  avoidIf,
  met: 2.5,
  ...extra,
});

export const YOGA_ITEMS: YogaItem[] = [
  A('tadasana', 'Tadasana', 'beginner', 30, []),
  A('vrikshasana', 'Vrikshasana', 'beginner', 30, ['balance'], { sides: true }),
  A('trikonasana', 'Trikonasana', 'beginner', 30, ['neck', 'balance'], { sides: true }),
  A('bhujangasana', 'Bhujangasana', 'beginner', 20, ['pregnancy', 'back', 'hernia', 'recentSurgery']),
  A('adho-mukha-svanasana', 'Adho Mukha Svanasana', 'beginner', 30, ['highBp', 'eyes', 'pregnancy']),
  A('virabhadrasana-1', 'Virabhadrasana I', 'intermediate', 30, ['highBp', 'heart', 'knee'], { sides: true, met: 3.0 }),
  A('virabhadrasana-2', 'Virabhadrasana II', 'beginner', 30, ['knee'], { sides: true, met: 3.0 }),
  A('setu-bandhasana', 'Setu Bandhasana', 'beginner', 30, ['neck', 'pregnancy', 'recentSurgery']),
  A('balasana', 'Balasana', 'beginner', 60, ['knee', 'pregnancy']),
  A('vajrasana', 'Vajrasana', 'beginner', 60, ['knee']),
  A('sukhasana', 'Sukhasana', 'beginner', 60, []),
  A('pawanmuktasana', 'Pawanmuktasana', 'beginner', 30, ['pregnancy', 'hernia', 'recentSurgery', 'back']),
  A('shavasana', 'Shavasana', 'beginner', 180, [], { met: 1.3 }),
  A('marjariasana', 'Marjariasana-Bitilasana', 'beginner', 40, ['knee']),
  A('paschimottanasana', 'Paschimottanasana', 'intermediate', 40, ['back', 'pregnancy', 'hernia']),
  // Surya Namaskar positions (one round = 12 steps, see SURYA_ROUND)
  A('pranamasana', 'Pranamasana', 'beginner', 6, []),
  A('hasta-uttanasana', 'Hasta Uttanasana', 'beginner', 6, ['back', 'balance']),
  A('padahastasana', 'Padahastasana', 'beginner', 6, ['back', 'highBp', 'eyes', 'pregnancy']),
  A('ashwa-sanchalanasana', 'Ashwa Sanchalanasana', 'beginner', 6, ['knee'], { sides: true }),
  A('phalakasana', 'Phalakasana', 'intermediate', 6, ['pregnancy', 'recentSurgery']),
  A('ashtanga-namaskara', 'Ashtanga Namaskara', 'intermediate', 6, ['pregnancy', 'recentSurgery', 'back']),
  // Chair yoga (seated, senior-friendly)
  A('chair-cat-cow', '', 'beginner', 40, []),
  A('chair-side-stretch', '', 'beginner', 20, [], { sides: true }),
  A('chair-twist', '', 'beginner', 20, ['back', 'pregnancy'], { sides: true }),
  A('chair-forward-bend', '', 'beginner', 30, ['highBp', 'eyes', 'back']),
  // Breathing (pranayama)
  { id: 'deep-breathing', sanskrit: 'Dirgha Pranayama', kind: 'breathing', level: 'beginner', holdSec: 120, avoidIf: [], met: 1.3, guideLines: 4 },
  { id: 'anulom-vilom', sanskrit: 'Anulom Vilom', kind: 'breathing', level: 'beginner', holdSec: 180, avoidIf: [], met: 1.3, guideLines: 4 },
  { id: 'bhramari', sanskrit: 'Bhramari', kind: 'breathing', level: 'beginner', holdSec: 120, avoidIf: [], met: 1.3, guideLines: 3 },
  {
    id: 'kapalabhati',
    sanskrit: 'Kapalabhati',
    kind: 'breathing',
    level: 'advanced',
    holdSec: 60,
    caution: true,
    avoidIf: ['pregnancy', 'highBp', 'heart', 'hernia', 'epilepsy', 'recentSurgery', 'eyes'],
    met: 2.0,
    guideLines: 3,
  },
  // Guided meditation
  { id: 'breath-awareness', kind: 'meditation', level: 'beginner', holdSec: 600, avoidIf: [], met: 1.0, guideLines: 6 },
  { id: 'body-scan', kind: 'meditation', level: 'beginner', holdSec: 600, avoidIf: [], met: 1.0, guideLines: 8 },
];

export const yogaItem = (id: string): YogaItem | undefined => YOGA_ITEMS.find((i) => i.id === id);

export interface YogaStep {
  item: string;
  sec: number;
  side?: 'left' | 'right';
}
export interface YogaSequence {
  id: string;
  level: YogaLevel;
  categories: YogaCategory[];
  restSec: number;
  steps: YogaStep[];
}

const S = (item: string, sec?: number): YogaStep[] => {
  const it = yogaItem(item)!;
  const len = sec ?? it.holdSec;
  return it.sides ? [{ item, sec: len, side: 'right' }, { item, sec: len, side: 'left' }] : [{ item, sec: len }];
};
/** One round of Surya Namaskar (right leg back first, left leg on the way forward). */
const SURYA_ROUND = (sec = 6): YogaStep[] => [
  { item: 'pranamasana', sec },
  { item: 'hasta-uttanasana', sec },
  { item: 'padahastasana', sec },
  { item: 'ashwa-sanchalanasana', sec, side: 'right' },
  { item: 'phalakasana', sec },
  { item: 'ashtanga-namaskara', sec },
  { item: 'bhujangasana', sec },
  { item: 'adho-mukha-svanasana', sec },
  { item: 'ashwa-sanchalanasana', sec, side: 'left' },
  { item: 'padahastasana', sec },
  { item: 'hasta-uttanasana', sec },
  { item: 'pranamasana', sec },
];
const rounds = (n: number, sec?: number) => Array.from({ length: n }, () => SURYA_ROUND(sec)).flat();

export const YOGA_SEQUENCES: YogaSequence[] = [
  {
    id: 'beginner-basics',
    level: 'beginner',
    categories: ['beginner'],
    restSec: 10,
    steps: [...S('tadasana'), ...S('vrikshasana'), ...S('virabhadrasana-2'), ...S('setu-bandhasana'), ...S('balasana'), ...S('shavasana', 120)],
  },
  {
    id: 'morning-energiser',
    level: 'beginner',
    categories: ['morning', 'beginner'],
    restSec: 8,
    steps: [...S('tadasana'), ...S('hasta-uttanasana', 15), ...S('vrikshasana'), ...S('trikonasana'), ...S('bhujangasana'), ...S('adho-mukha-svanasana'), ...S('balasana', 30)],
  },
  {
    id: 'evening-unwind',
    level: 'beginner',
    categories: ['evening', 'relaxation'],
    restSec: 8,
    steps: [...S('marjariasana'), ...S('balasana'), ...S('setu-bandhasana'), ...S('pawanmuktasana'), ...S('deep-breathing', 90), ...S('shavasana')],
  },
  {
    id: 'surya-namaskar-3',
    level: 'intermediate',
    categories: ['morning', 'weight', 'intermediate'],
    restSec: 0,
    steps: [...rounds(3), ...S('shavasana', 60)],
  },
  {
    id: 'weight-flow',
    level: 'intermediate',
    categories: ['weight', 'intermediate'],
    restSec: 8,
    steps: [...rounds(2), ...S('virabhadrasana-1', 40), ...S('virabhadrasana-2', 40), ...S('trikonasana'), ...S('setu-bandhasana', 40), ...S('shavasana', 90)],
  },
  {
    id: 'flexibility',
    level: 'intermediate',
    categories: ['flexibility', 'intermediate'],
    restSec: 10,
    steps: [...S('marjariasana'), ...S('adho-mukha-svanasana', 40), ...S('trikonasana', 40), ...S('bhujangasana', 30), ...S('paschimottanasana'), ...S('setu-bandhasana'), ...S('balasana')],
  },
  {
    id: 'advanced-flow',
    level: 'advanced',
    categories: ['advanced'],
    restSec: 5,
    steps: [...rounds(5, 5), ...S('virabhadrasana-1', 60), ...S('virabhadrasana-2', 60), ...S('paschimottanasana', 60), ...S('kapalabhati'), ...S('shavasana', 120)],
  },
  {
    id: 'relaxation',
    level: 'beginner',
    categories: ['relaxation', 'evening'],
    restSec: 5,
    steps: [...S('balasana'), ...S('pawanmuktasana'), ...S('deep-breathing'), ...S('shavasana', 300)],
  },
  {
    id: 'breathing-basics',
    level: 'beginner',
    categories: ['breathing', 'beginner'],
    restSec: 15,
    steps: [...S('sukhasana', 30), ...S('deep-breathing'), ...S('anulom-vilom'), ...S('bhramari')],
  },
  {
    id: 'breathing-advanced',
    level: 'advanced',
    categories: ['breathing', 'advanced'],
    restSec: 30,
    steps: [...S('sukhasana', 30), ...S('kapalabhati'), ...S('kapalabhati'), ...S('anulom-vilom', 120)],
  },
  { id: 'meditation-breath', level: 'beginner', categories: ['meditation'], restSec: 0, steps: [...S('sukhasana', 30), ...S('breath-awareness')] },
  { id: 'meditation-body-scan', level: 'beginner', categories: ['meditation', 'relaxation', 'evening'], restSec: 0, steps: [...S('body-scan')] },
  {
    id: 'chair-yoga',
    level: 'beginner',
    categories: ['chair', 'senior'],
    restSec: 10,
    steps: [...S('chair-cat-cow'), ...S('chair-side-stretch'), ...S('chair-twist'), ...S('chair-forward-bend'), ...S('deep-breathing', 90)],
  },
  {
    id: 'senior-gentle',
    level: 'beginner',
    categories: ['senior', 'beginner'],
    restSec: 15,
    steps: [...S('tadasana'), ...S('chair-side-stretch'), ...S('chair-cat-cow'), ...S('vajrasana', 45), ...S('deep-breathing'), ...S('shavasana', 120)],
  },
];

export const yogaSequence = (id: string) => YOGA_SEQUENCES.find((s) => s.id === id);

export function sequenceItems(seq: Pick<YogaSequence, 'steps'>): YogaItem[] {
  return [...new Set(seq.steps.map((s) => s.item))].map((id) => yogaItem(id)).filter((x): x is YogaItem => !!x);
}

/** True when the sequence needs the safety warning (an item marked caution, or an advanced sequence). */
export function needsCaution(seq: Pick<YogaSequence, 'steps'> & { level?: YogaLevel }): boolean {
  return seq.level === 'advanced' || sequenceItems(seq).some((i) => i.caution);
}

/** The user's safety-check answers that match items in this sequence (shown before starting). */
export function matchingFlags(seq: Pick<YogaSequence, 'steps'>, flags: readonly SafetyFlag[]): SafetyFlag[] {
  const set = new Set<SafetyFlag>();
  for (const i of sequenceItems(seq)) for (const f of i.avoidIf) if (flags.includes(f)) set.add(f);
  return SAFETY_FLAGS.filter((f) => set.has(f));
}

/**
 * Sequences suggested to this user: never caution/advanced ones for beginners or anyone with a safety flag, never
 * one containing an item that matches a flag, and nothing above the user's level.
 */
export function recommendedSequences(user: { experience?: YogaLevel; flags: readonly SafetyFlag[] }): YogaSequence[] {
  const rank = { beginner: 0, intermediate: 1, advanced: 2 } as const;
  const level = user.experience ?? 'beginner';
  return YOGA_SEQUENCES.filter((s) => {
    if (rank[s.level] > rank[level]) return false;
    if (needsCaution(s) && (level === 'beginner' || user.flags.length > 0)) return false;
    return matchingFlags(s, user.flags).length === 0;
  });
}

/** Total length in seconds including rests (no get-ready time). */
export const sequenceLengthSec = (seq: Pick<YogaSequence, 'steps' | 'restSec'>) =>
  seq.steps.reduce((a, s) => a + s.sec, 0) + Math.max(0, seq.steps.length - 1) * seq.restSec;

/** Calorie ESTIMATE for the time actually spent in poses (MET × kg × hours). */
export function yogaKcal(seq: Pick<YogaSequence, 'steps'>, workSec: number, weightKg: number): number {
  const total = seq.steps.reduce((a, s) => a + s.sec, 0);
  if (!total || workSec <= 0) return 0;
  const avgMet = seq.steps.reduce((a, s) => a + (yogaItem(s.item)?.met ?? 2.5) * s.sec, 0) / total;
  return Math.round(avgMet * weightKg * (Math.min(workSec, total * 2) / 3600));
}

/** A user-built routine stored at users/{uid}/yogaRoutines/{id}. Only known items, 1–60 steps, 5 s–30 min each. */
export function cleanRoutine(r: { name: string; restSec: number; steps: YogaStep[] }) {
  const steps = r.steps
    .filter((s) => yogaItem(s.item))
    .slice(0, 60)
    .map((s) => ({ item: s.item, sec: Math.min(1800, Math.max(5, Math.round(s.sec))), ...(s.side ? { side: s.side } : {}) }));
  return { name: r.name.trim().slice(0, 60), restSec: Math.min(120, Math.max(0, Math.round(r.restSec))), steps };
}

/**
 * Spoken guidance for breathing and meditation steps: line k of the item's guide is due `GUIDE_LEAD_MS` after the
 * step starts plus k equal parts of the rest of the step. Returns the lines due in the active-time window (from, to].
 */
export const GUIDE_LEAD_MS = 3000;
export function guideCuesBetween(run: TimerRun, steps: YogaStep[], fromMs: number, toMs: number): Array<{ at: number; step: number; line: number }> {
  if (toMs <= fromMs) return [];
  const out: Array<{ at: number; step: number; line: number }> = [];
  for (const b of blocks(run)) {
    if (b.phase !== 'work' || b.end === null) continue;
    const step = steps[b.round - 1];
    const n = step ? (yogaItem(step.item)?.guideLines ?? 0) : 0;
    if (!n) continue;
    const span = Math.max(0, b.end - b.start - GUIDE_LEAD_MS);
    for (let k = 0; k < n; k++) {
      const at = b.start + GUIDE_LEAD_MS + Math.floor((k * span) / n);
      if (at > fromMs && at <= toMs && at < b.end) out.push({ at, step: b.round - 1, line: k });
    }
  }
  return out;
}
