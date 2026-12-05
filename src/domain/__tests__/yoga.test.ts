import { describe, it, expect } from 'vitest';
import en from '../../locales/en.json';
import {
  YOGA_ITEMS,
  YOGA_SEQUENCES,
  YOGA_CATEGORIES,
  needsCaution,
  matchingFlags,
  recommendedSequences,
  sequenceLengthSec,
  yogaKcal,
  cleanRoutine,
  yogaSequence,
  guideCuesBetween,
} from '../yoga';
import { normalizePlan, startRun } from '../timer';

type Txt = { name: string; steps: string; breath: string; safety: string; guide?: Record<string, string> };
const items = (en as unknown as { yoga: { items: Record<string, Txt>; sequences: Record<string, { name: string }>; categories: Record<string, string> } }).yoga;

describe('yoga catalogue', () => {
  it('has the required asanas and practices, each with full English text', () => {
    for (const id of [
      'tadasana', 'vrikshasana', 'trikonasana', 'bhujangasana', 'adho-mukha-svanasana', 'virabhadrasana-1', 'virabhadrasana-2',
      'setu-bandhasana', 'balasana', 'vajrasana', 'sukhasana', 'pawanmuktasana', 'shavasana', 'kapalabhati', 'anulom-vilom', 'body-scan',
    ])
      expect(YOGA_ITEMS.some((i) => i.id === id), id).toBe(true);
    for (const i of YOGA_ITEMS) {
      const t = items.items[i.id];
      expect(t, i.id).toBeTruthy();
      for (const k of ['name', 'steps', 'breath', 'safety'] as const) expect(t[k].length, `${i.id}.${k}`).toBeGreaterThan(3);
      expect(Object.keys(t.guide ?? {}).length, `${i.id} guide lines`).toBe(i.guideLines ?? 0);
    }
  });
  it('every sequence uses known items, has a name, fits the timer and covers every category', () => {
    for (const s of YOGA_SEQUENCES) {
      expect(items.sequences[s.id]?.name, s.id).toBeTruthy();
      for (const st of s.steps) expect(YOGA_ITEMS.some((i) => i.id === st.item), `${s.id}: ${st.item}`).toBe(true);
      expect(s.steps.length).toBeLessThanOrEqual(100);
      const plan = { mode: 'sequence' as const, steps: s.steps.map((x) => x.sec), restSec: s.restSec, prepSec: 0 };
      expect(normalizePlan(plan)).toEqual(plan);
    }
    for (const c of YOGA_CATEGORIES) {
      expect(YOGA_SEQUENCES.some((s) => s.categories.includes(c)), c).toBe(true);
      expect(items.categories[c], c).toBeTruthy();
    }
  });
  it('Surya Namaskar has 12 positions per round', () => {
    expect(yogaSequence('surya-namaskar-3')!.steps.filter((s) => s.item !== 'shavasana')).toHaveLength(36);
  });
});

describe('yoga safety', () => {
  it('advanced breathing needs the warning', () => {
    expect(needsCaution(yogaSequence('breathing-advanced')!)).toBe(true);
    expect(needsCaution(yogaSequence('advanced-flow')!)).toBe(true);
    expect(needsCaution(yogaSequence('breathing-basics')!)).toBe(false);
  });
  it('lists the user answers that match a sequence', () => {
    expect(matchingFlags(yogaSequence('breathing-advanced')!, ['pregnancy', 'knee'])).toEqual(['pregnancy']);
    expect(matchingFlags(yogaSequence('meditation-body-scan')!, ['pregnancy', 'highBp'])).toEqual([]);
  });
  it('never suggests caution sessions to beginners or to users with any safety answer', () => {
    const beginner = recommendedSequences({ experience: 'beginner', flags: [] });
    expect(beginner.every((s) => s.level === 'beginner' && !needsCaution(s))).toBe(true);
    expect(beginner.length).toBeGreaterThan(3);
    const advanced = recommendedSequences({ experience: 'advanced', flags: [] });
    expect(advanced.some((s) => s.id === 'advanced-flow')).toBe(true);
    const flagged = recommendedSequences({ experience: 'advanced', flags: ['back'] });
    expect(flagged.some((s) => needsCaution(s))).toBe(false);
    expect(flagged.every((s) => matchingFlags(s, ['back']).length === 0)).toBe(true);
    const pregnant = recommendedSequences({ experience: 'intermediate', flags: ['pregnancy'] });
    expect(pregnant.map((s) => s.id)).toContain('meditation-body-scan');
    expect(pregnant.map((s) => s.id)).not.toContain('surya-namaskar-3');
  });
});

describe('yoga numbers', () => {
  it('length includes rests between steps', () => {
    expect(sequenceLengthSec({ restSec: 10, steps: [{ item: 'tadasana', sec: 30 }, { item: 'balasana', sec: 60 }] })).toBe(100);
  });
  it('calorie estimate is MET x kg x hours of practice', () => {
    expect(yogaKcal({ steps: [{ item: 'tadasana', sec: 3600 }] }, 3600, 70)).toBe(Math.round(2.5 * 70));
    expect(yogaKcal({ steps: [{ item: 'tadasana', sec: 60 }] }, 0, 70)).toBe(0);
  });
  it('cleans a user routine', () => {
    expect(
      cleanRoutine({ name: '  Morning  ', restSec: 999, steps: [{ item: 'tadasana', sec: 1 }, { item: 'made-up', sec: 30 }, { item: 'vrikshasana', sec: 99999, side: 'left' }] }),
    ).toEqual({ name: 'Morning', restSec: 120, steps: [{ item: 'tadasana', sec: 5 }, { item: 'vrikshasana', sec: 1800, side: 'left' }] });
  });
});

describe('guided lines', () => {
  it('spreads the guide lines over each guided step, once each', () => {
    const steps = [{ item: 'tadasana', sec: 30 }, { item: 'bhramari', sec: 63 }];
    const run = startRun({ mode: 'sequence', steps: [30, 63], restSec: 0 }, 0);
    const all = guideCuesBetween(run, steps, -1, 200_000);
    expect(all).toEqual([
      { at: 33_000, step: 1, line: 0 },
      { at: 53_000, step: 1, line: 1 },
      { at: 73_000, step: 1, line: 2 },
    ]);
    expect(guideCuesBetween(run, steps, 0, 53_000).length + guideCuesBetween(run, steps, 53_000, 200_000).length).toBe(3);
  });
});
