import { describe, expect, it } from 'vitest';
import foods from '../../data/planFoods.json';
import { buildMealPlan, dayTotals, effectiveDiet, isAllowed, servingsFor, setServings, swapItem, type MealPlanPrefs, type PlanFood } from '../mealPlan';
import { blockedKinds, buildFitnessPlan, weeklyMinutes, type FitnessPrefs } from '../fitnessPlan';
import { TIMER_PRESETS } from '../timer';
import { YOGA_SEQUENCES } from '../yoga';

const FOODS = foods as PlanFood[];
const base: MealPlanPrefs = {
  diet: 'vegetarian',
  allergies: [],
  restrictions: [],
  cuisines: [],
  country: 'IN',
  budget: false,
  have: [],
  diabetes: false,
  calories: 2000,
  proteinG: 90,
  days: 7,
  start: '2026-12-07',
  seed: 42,
};
const byId = new Map(FOODS.map((f) => [f.id, f]));
const used = (days: ReturnType<typeof buildMealPlan>) => days.flatMap((d) => d.meals.flatMap((m) => m.items.map((i) => byId.get(i.foodId)!)));

describe('plan foods data', () => {
  it('every food has real per-serving nutrition and tags from its recipe', () => {
    expect(FOODS.length).toBeGreaterThan(200);
    for (const f of FOODS) {
      expect(f.id.startsWith('dish-')).toBe(true);
      expect(f.perServing.calories).toBeGreaterThan(0);
      expect(f.serving.grams).toBeGreaterThan(0);
      expect(['vegan', 'vegetarian', 'eggetarian', 'pescatarian', 'non_vegetarian']).toContain(f.diet);
    }
    expect(byId.get('dish-in-chicken-dum-biryani')!.diet).toBe('non_vegetarian');
    expect(byId.get('dish-ni-phulka')!.diet).toBe('vegan');
    expect(byId.get('dish-ni-paneer-paratha')!.allergens).toContain('dairy');
  });
});

describe('meal plan builder', () => {
  it('is deterministic for a seed and fills 7 days x 4 meals', () => {
    const a = buildMealPlan(FOODS, base);
    expect(a).toEqual(buildMealPlan(FOODS, base));
    expect(a).toHaveLength(7);
    expect(a[0].date).toBe('2026-12-07');
    expect(a[6].date).toBe('2026-12-13');
    for (const d of a) for (const m of d.meals) expect(m.items.length).toBeGreaterThan(0);
  });

  it('daily calories land near the target', () => {
    for (const target of [1500, 2000, 2600]) {
      const days = buildMealPlan(FOODS, { ...base, calories: target });
      const avg = days.reduce((s, d) => s + dayTotals(d).calories, 0) / days.length;
      expect(Math.abs(avg - target) / target).toBeLessThan(0.2);
    }
  });

  it('never breaks the diet', () => {
    for (const diet of ['vegan', 'vegetarian', 'eggetarian', 'pescatarian'] as const) {
      const allowed = { vegan: ['vegan'], vegetarian: ['vegan', 'vegetarian'], eggetarian: ['vegan', 'vegetarian', 'eggetarian'], pescatarian: ['vegan', 'vegetarian', 'eggetarian', 'pescatarian'] }[diet];
      for (const seed of [1, 2, 3]) for (const f of used(buildMealPlan(FOODS, { ...base, diet, seed }))) expect(allowed).toContain(f.diet);
    }
  });

  it('never includes an allergen the user listed', () => {
    for (const allergies of [['dairy'], ['peanuts', 'gluten'], ['lentils']]) {
      const list = used(buildMealPlan(FOODS, { ...base, allergies }));
      expect(list.length).toBeGreaterThan(0);
      for (const f of list) for (const a of allergies) expect(f.allergens).not.toContain(a);
    }
  });

  it('restrictions narrow the diet (jain, vegan restriction on a non-veg profile)', () => {
    expect(effectiveDiet('non_vegetarian', ['vegan'])).toBe('vegan');
    expect(effectiveDiet('non_vegetarian', ['eggetarian'])).toBe('eggetarian');
    for (const f of used(buildMealPlan(FOODS, { ...base, restrictions: ['jain'] }))) expect(f.jain).toBe(true);
    const pork = FOODS.find((f) => f.ingredients.includes('pork'));
    if (pork) expect(isAllowed(pork, { ...base, diet: 'non_vegetarian', restrictions: ['halal'] })).toBe(false);
  });

  it('diabetes: no drinks, more fibre than without', () => {
    const fib = (diabetes: boolean) => {
      const d = buildMealPlan(FOODS, { ...base, diabetes });
      return d.reduce((s, x) => s + dayTotals(x).fiberG / dayTotals(x).calories, 0);
    };
    for (const f of used(buildMealPlan(FOODS, { ...base, diabetes: true }))) expect(f.role).not.toBe('drink');
    expect(fib(true)).toBeGreaterThan(fib(false));
  });

  it('prefers the chosen cuisine and budget dishes', () => {
    const si = used(buildMealPlan(FOODS, { ...base, cuisines: ['South Indian'] }));
    expect(si.filter((f) => f.cuisine === 'South Indian').length / si.length).toBeGreaterThan(0.3);
    const cheap = used(buildMealPlan(FOODS, { ...base, budget: true }));
    expect(cheap.filter((f) => f.budget).length / cheap.length).toBeGreaterThan(0.7);
  });

  it('servings round to whole pieces or half bowls', () => {
    const roti = byId.get('dish-ni-phulka')!;
    expect(servingsFor(roti, 300)).toBe(4);
    expect(servingsFor(roti, 10)).toBe(1);
    const dal = byId.get('dish-ni-dal-tadka')!;
    expect(servingsFor(dal, 230) % 0.5).toBe(0);
    expect(servingsFor(dal, 5000)).toBe(2);
  });

  it('edits: swap keeps the role and diet, servings change recomputes, 0 removes', () => {
    const [day] = buildMealPlan(FOODS, { ...base, days: 1 });
    const lunch = day.meals.find((m) => m.slot === 'lunch')!;
    const before = byId.get(lunch.items[0].foodId)!;
    const swapped = swapItem(FOODS, base, day, 'lunch', 0, 7);
    const after = byId.get(swapped.meals.find((m) => m.slot === 'lunch')!.items[0].foodId)!;
    expect(after.id).not.toBe(before.id);
    expect(after.role).toBe(before.role);
    expect(['vegan', 'vegetarian']).toContain(after.diet);
    const doubled = setServings(FOODS, day, 'lunch', 0, lunch.items[0].servings * 2);
    expect(doubled.meals.find((m) => m.slot === 'lunch')!.items[0].calories).toBeCloseTo(lunch.items[0].calories * 2, -1);
    const removed = setServings(FOODS, day, 'lunch', 0, 0);
    expect(removed.meals.find((m) => m.slot === 'lunch')!.items).toHaveLength(lunch.items.length - 1);
  });
});

const fp: FitnessPrefs = {
  goal: 'fitness',
  experience: 'intermediate',
  age: 35,
  equipment: 'none',
  days: [1, 2, 3, 4, 5, 6],
  minutes: 30,
  flags: [],
  clinicianNote: '',
  weeks: 1,
  start: '2026-12-07',
};
const kinds = (r: ReturnType<typeof buildFitnessPlan>) => r.days.flatMap((d) => d.sessions.map((s) => s.kind));

describe('fitness planning engine', () => {
  it('builds a week on the chosen days with sessions that open real timers or yoga sequences', () => {
    const r = buildFitnessPlan(fp);
    expect(r.days).toHaveLength(7);
    const timers = new Set(TIMER_PRESETS.map((t) => t.id));
    const yoga = new Set(YOGA_SEQUENCES.map((s) => s.id));
    for (const d of r.days) for (const s of d.sessions) if (s.ref) expect(timers.has(s.ref) || yoga.has(s.ref)).toBe(true);
    // Sunday (not chosen) has no training session.
    expect(r.days.find((d) => d.date === '2026-12-13')!.sessions.filter((s) => s.kind !== 'walk')).toHaveLength(0);
    expect(r.days.filter((d) => d.sessions.length).length).toBeGreaterThanOrEqual(4);
  });

  it('4-week plan builds up then eases off', () => {
    const r = buildFitnessPlan({ ...fp, weeks: 4 });
    expect(r.days).toHaveLength(28);
    const w = weeklyMinutes(r.days);
    expect(w[1]).toBeGreaterThan(w[0]);
    expect(w[2]).toBeGreaterThan(w[1]);
    expect(w[3]).toBeLessThan(w[2]);
  });

  it('health limits remove unsafe sessions and keep effort easy', () => {
    const knee = buildFitnessPlan({ ...fp, goal: 'endurance', flags: ['knee'] });
    expect(kinds(knee)).not.toContain('run');
    expect(kinds(knee)).not.toContain('intervals');
    expect(knee.removed).toContain('run');
    const heart = buildFitnessPlan({ ...fp, experience: 'advanced', goal: 'lose', flags: ['heart'] });
    for (const d of heart.days) for (const s of d.sessions) expect(s.intensity).toBe('easy');
    expect(heart.notices).toEqual(expect.arrayContaining(['limits', 'easyOnly']));
    const surgery = buildFitnessPlan({ ...fp, goal: 'muscle', flags: ['recentSurgery'] });
    expect(kinds(surgery).every((k) => k === 'walk' || k === 'yoga')).toBe(true);
  });

  it('beginners and adults 65+ get no intervals; yoga respects limits', () => {
    expect(blockedKinds({ flags: [], age: 70, experience: 'advanced' })).toContain('intervals');
    expect(blockedKinds({ flags: [], age: 30, experience: 'beginner' })).toContain('intervals');
    const r = buildFitnessPlan({ ...fp, goal: 'flexibility', flags: ['pregnancy'] });
    const ids = r.days.flatMap((d) => d.sessions).filter((s) => s.kind === 'yoga').map((s) => s.ref);
    for (const id of ids) {
      const seq = YOGA_SEQUENCES.find((s) => s.id === id)!;
      expect(seq.level).not.toBe('advanced');
    }
  });

  it('diabetes goal: activity every day, short walks after meals, clinician note shown first', () => {
    const r = buildFitnessPlan({ ...fp, goal: 'diabetes', days: [1, 3, 5], clinicianNote: 'No running' });
    for (const d of r.days) expect(d.sessions.length).toBeGreaterThan(0);
    expect(r.days.every((d) => d.sessions.some((s) => s.focus === 'afterMeals'))).toBe(true);
    expect(r.notices[0]).toBe('clinician');
    expect(r.notices).toContain('diabetes');
  });
});
