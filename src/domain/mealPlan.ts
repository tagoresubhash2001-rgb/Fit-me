/**
 * Rules-based meal plan builder (Phase 7 C). It picks FitMe standard recipes (src/data/planFoods.json: nutrition
 * computed from IFCT 2017 / USDA ingredients; diet, allergen and budget tags from the ingredient list) to match
 * the user's own calorie and protein targets, diet, allergies, restrictions, cuisine, budget and the ingredients
 * they have. It is deterministic for a given seed, so tests are exact, and every pick can be edited.
 *
 * It is not a clinical diet: the screen shows a "not a replacement for a dietitian" disclaimer.
 */
import { matchAllergens, matchRestrictions } from './allergens';
import { addDays } from './dates';

export type DietType = 'vegetarian' | 'non_vegetarian' | 'eggetarian' | 'vegan' | 'pescatarian';
export type DietClass = 'vegan' | 'vegetarian' | 'eggetarian' | 'pescatarian' | 'non_vegetarian';
export type PlanSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export const PLAN_SLOTS: PlanSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];

export interface PlanFood {
  id: string;
  name: string;
  names?: Record<string, string>;
  cuisine: string;
  category: string;
  countries: string[];
  role: 'base' | 'side' | 'full' | 'snack' | 'drink';
  slots: PlanSlot[];
  serving: { label: string; labels?: Record<string, string>; grams: number };
  perServing: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number };
  diet: DietClass;
  allergens: string[];
  budget: boolean;
  jain: boolean;
  ingredients: string[];
}

export interface MealPlanPrefs {
  diet: DietType;
  allergies: string[];
  restrictions: string[];
  /** Cuisine names from PlanFood.cuisine to prefer; empty = any. */
  cuisines: string[];
  country: string;
  budget: boolean;
  /** Ingredient keys the user has at home (PlanFood.ingredients); dishes using them are preferred. */
  have: string[];
  /** The user tracks diabetes: no sweet drinks, more fibre, smaller snacks. Never changes calorie targets. */
  diabetes: boolean;
  calories: number;
  proteinG: number;
  days: number;
  start: string;
  seed: number;
}

export interface PlanItem {
  foodId: string;
  name: string;
  servings: number;
  servingLabel: string;
  grams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}
export interface PlanMeal {
  slot: PlanSlot;
  items: PlanItem[];
}
export interface PlanDay {
  date: string;
  meals: PlanMeal[];
}
export interface Totals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

/** Share of the day's calories per meal. */
export const SLOT_SHARE: Record<PlanSlot, number> = { breakfast: 0.25, lunch: 0.35, snack: 0.1, dinner: 0.3 };

const ALLOWED: Record<DietType, DietClass[]> = {
  vegan: ['vegan'],
  vegetarian: ['vegan', 'vegetarian'],
  eggetarian: ['vegan', 'vegetarian', 'eggetarian'],
  pescatarian: ['vegan', 'vegetarian', 'eggetarian', 'pescatarian'],
  non_vegetarian: ['vegan', 'vegetarian', 'eggetarian', 'pescatarian', 'non_vegetarian'],
};

/** Ingredient-level exclusions for restrictions (the name-based check in allergens.ts runs as well). */
const RESTRICTION_INGREDIENTS: Record<string, string[]> = {
  halal: ['pork'],
  no_pork: ['pork'],
  no_beef: ['beefMince'],
  kosher: ['pork', 'prawns'],
};

const DIET_BY_RESTRICTION: Record<string, DietType> = { vegan: 'vegan', vegetarian: 'vegetarian', eggetarian: 'eggetarian', jain: 'vegetarian' };

/** The strictest diet among the profile diet and diet-type restrictions. */
export function effectiveDiet(diet: DietType, restrictions: string[]): DietType {
  let allowed = ALLOWED[diet];
  for (const r of restrictions) {
    const d = DIET_BY_RESTRICTION[r];
    if (d) allowed = allowed.filter((c) => ALLOWED[d].includes(c));
  }
  return (Object.keys(ALLOWED) as DietType[]).find((k) => ALLOWED[k].length === allowed.length && ALLOWED[k].every((c) => allowed.includes(c))) ?? 'vegan';
}

/** Hard filters: diet, restrictions, allergies. A food that fails any of them is never suggested. */
export function isAllowed(f: PlanFood, p: Pick<MealPlanPrefs, 'diet' | 'allergies' | 'restrictions' | 'diabetes'>): boolean {
  if (!ALLOWED[effectiveDiet(p.diet, p.restrictions)].includes(f.diet)) return false;
  if (p.restrictions.includes('jain') && !f.jain) return false;
  for (const r of p.restrictions) if ((RESTRICTION_INGREDIENTS[r] ?? []).some((i) => f.ingredients.includes(i))) return false;
  if (p.allergies.some((a) => f.allergens.includes(a))) return false;
  const names = [f.name, ...Object.values(f.names ?? {})];
  if (matchAllergens(names, p.allergies).length || matchRestrictions(names, p.restrictions).length) return false;
  if (p.diabetes && f.role === 'drink') return false;
  return true;
}

/** Small deterministic random generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whole pieces for countable units; halves for bowls, plates, cups. */
export function countable(f: PlanFood): boolean {
  return /\b(piece|slice|roll)\b/i.test(f.serving.label);
}

/** Servings that bring the food close to `kcal`, rounded to the unit and kept within sensible limits. */
export function servingsFor(f: PlanFood, kcal: number): number {
  const raw = kcal / Math.max(1, f.perServing.calories);
  if (countable(f)) return Math.min(6, Math.max(1, Math.round(raw)));
  return Math.min(2, Math.max(0.5, Math.round(raw * 2) / 2));
}

export function item(f: PlanFood, servings: number): PlanItem {
  const s = f.perServing;
  const r1 = (n: number) => Math.round(n * servings * 10) / 10;
  return {
    foodId: f.id,
    name: f.name,
    servings,
    servingLabel: f.serving.label,
    grams: Math.round(f.serving.grams * servings),
    calories: Math.round(s.calories * servings),
    proteinG: r1(s.proteinG),
    carbsG: r1(s.carbsG),
    fatG: r1(s.fatG),
    fiberG: r1(s.fiberG),
  };
}

export function totals(items: PlanItem[]): Totals {
  const t = items.reduce(
    (a, i) => ({ calories: a.calories + i.calories, proteinG: a.proteinG + i.proteinG, carbsG: a.carbsG + i.carbsG, fatG: a.fatG + i.fatG, fiberG: a.fiberG + i.fiberG }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 },
  );
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { calories: Math.round(t.calories), proteinG: r1(t.proteinG), carbsG: r1(t.carbsG), fatG: r1(t.fatG), fiberG: r1(t.fiberG) };
}

export const dayTotals = (d: PlanDay) => totals(d.meals.flatMap((m) => m.items));

/** Preference score: protein and fibre density, cuisine, country, budget, ingredients at home. */
export function score(f: PlanFood, p: MealPlanPrefs): number {
  const kcal = Math.max(1, f.perServing.calories);
  const proteinShare = (f.perServing.proteinG * 4) / kcal;
  const fiberPer100 = (f.perServing.fiberG * 100) / kcal;
  const targetProteinShare = p.calories > 0 ? (p.proteinG * 4) / p.calories : 0.2;
  let s = 6 * Math.min(proteinShare, targetProteinShare * 1.5) + (p.diabetes ? 0.6 : 0.25) * fiberPer100;
  if (p.cuisines.length && p.cuisines.includes(f.cuisine)) s += 1.5;
  if (f.countries.includes(p.country)) s += 0.5;
  if (p.budget && f.budget) s += 0.8;
  if (p.have.length) s += f.ingredients.filter((i) => p.have.includes(i)).length / Math.max(1, f.ingredients.length);
  if (p.diabetes && f.role === 'snack' && f.perServing.calories > 250) s -= 1;
  return s;
}

/** Pick one of the best few, skipping foods used in the last `avoid` picks. */
function pick(cands: PlanFood[], p: MealPlanPrefs, rand: () => number, recent: string[]): PlanFood | undefined {
  const fresh = cands.filter((f) => !recent.includes(f.id));
  const pool = (fresh.length ? fresh : cands).map((f) => ({ f, s: score(f, p) + rand() * 0.6 })).sort((a, b) => b.s - a.s);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * Math.min(4, pool.length)))]?.f;
}

export interface Pools {
  full: Record<PlanSlot, PlanFood[]>;
  base: PlanFood[];
  side: PlanFood[];
}

export function pools(foods: PlanFood[], p: MealPlanPrefs): Pools {
  const ok = foods.filter((f) => isAllowed(f, p));
  const full = { breakfast: [], lunch: [], snack: [], dinner: [] } as Record<PlanSlot, PlanFood[]>;
  for (const f of ok)
    for (const s of f.slots) if (f.role === 'full' || ((f.role === 'snack' || f.role === 'drink') && s === 'snack')) full[s].push(f);
  return { full, base: ok.filter((f) => f.role === 'base'), side: ok.filter((f) => f.role === 'side') };
}

/** One meal for a slot. Lunch and dinner alternate between a full plate and roti / rice with a curry or dal. */
export function buildMeal(slot: PlanSlot, kcal: number, pl: Pools, p: MealPlanPrefs, rand: () => number, recent: string[]): PlanMeal {
  const combo = (slot === 'lunch' || slot === 'dinner') && pl.base.length && pl.side.length && (rand() < 0.55 || !pl.full[slot].length);
  if (combo) {
    const side = pick(pl.side, p, rand, recent)!;
    const sideServ = servingsFor(side, kcal * 0.4);
    const base = pick(pl.base, p, rand, recent)!;
    const baseServ = servingsFor(base, Math.max(base.perServing.calories, kcal - side.perServing.calories * sideServ));
    return { slot, items: [item(base, baseServ), item(side, sideServ)] };
  }
  const f = pick(pl.full[slot], p, rand, recent);
  return { slot, items: f ? [item(f, servingsFor(f, kcal))] : [] };
}

export function buildMealPlan(foods: PlanFood[], p: MealPlanPrefs): PlanDay[] {
  const rand = rng(p.seed);
  const pl = pools(foods, p);
  const recent: string[] = [];
  const days: PlanDay[] = [];
  for (let d = 0; d < Math.max(1, Math.min(7, p.days)); d++) {
    const meals = PLAN_SLOTS.map((slot) => {
      const m = buildMeal(slot, p.calories * SLOT_SHARE[slot], pl, p, rand, recent);
      for (const i of m.items) recent.push(i.foodId);
      while (recent.length > 10) recent.shift();
      return m;
    });
    days.push(fitDay(foods, topUpProtein(pl, p, { date: addDays(p.start, d), meals }), p.calories));
  }
  return days;
}

const proteinShareOf = (f: PlanFood) => (f.perServing.proteinG * 4) / Math.max(1, f.perServing.calories);

/**
 * When the day is short of the protein target, add one protein-rich side (dal, curry, paneer, egg or meat as the
 * diet allows) to lunch, then dinner. fitDay then trims the starchy items to keep calories on target.
 */
export function topUpProtein(pl: Pools, p: MealPlanPrefs, day: PlanDay): PlanDay {
  let cur = day;
  for (const slot of ['lunch', 'dinner'] as PlanSlot[]) {
    if (dayTotals(cur).proteinG >= p.proteinG * 0.85) break;
    const inDay = new Set(cur.meals.flatMap((m) => m.items.map((i) => i.foodId)));
    const best = pl.side.filter((f) => !inDay.has(f.id) && proteinShareOf(f) >= 0.2).sort((a, b) => proteinShareOf(b) - proteinShareOf(a))[0];
    if (!best) break;
    cur = { ...cur, meals: cur.meals.map((m) => (m.slot === slot ? { ...m, items: [...m.items, item(best, 1)] } : m)) };
  }
  return cur;
}

/**
 * Brings a day's calories within about 10 % of the target by changing servings one step at a time (a piece, or half
 * a bowl), always taking the change that helps most. Snack portions are left alone.
 */
export function fitDay(foods: PlanFood[], day: PlanDay, target: number): PlanDay {
  let cur = day;
  for (let n = 0; n < 12; n++) {
    const diff = target - dayTotals(cur).calories;
    if (Math.abs(diff) <= target * 0.08) break;
    let best: { d: PlanDay; gap: number } | null = null;
    for (const m of cur.meals) {
      if (m.slot === 'snack') continue;
      m.items.forEach((it, i) => {
        const f = foods.find((x) => x.id === it.foodId);
        if (!f) return;
        const next = it.servings + Math.sign(diff) * servingStep(f);
        const max = countable(f) ? 6 : 2;
        if (next < servingStep(f) || next > max) return;
        const d = setServings(foods, cur, m.slot, i, next);
        // Trim starchy items before protein-rich ones; add to protein-rich ones first.
        const bias = (diff < 0 ? proteinShareOf(f) : -proteinShareOf(f)) * target * 0.2;
        const gap = Math.abs(target - dayTotals(d).calories);
        if (gap < Math.abs(diff) && (!best || gap + bias < best.gap)) best = { d, gap: gap + bias };
      });
    }
    if (!best) break;
    cur = (best as { d: PlanDay }).d;
  }
  return cur;
}

/** Replace one item with the next best alternative of the same role (edit: "Swap"). */
export function swapItem(foods: PlanFood[], p: MealPlanPrefs, day: PlanDay, slot: PlanSlot, index: number, seed: number): PlanDay {
  const meal = day.meals.find((m) => m.slot === slot);
  const cur = meal?.items[index];
  const curFood = cur && foods.find((f) => f.id === cur.foodId);
  if (!meal || !cur || !curFood) return day;
  const pl = pools(foods, p);
  const cands = curFood.role === 'base' ? pl.base : curFood.role === 'side' ? pl.side : pl.full[slot];
  const used = meal.items.map((i) => i.foodId);
  const next = pick(cands.filter((f) => !used.includes(f.id)), p, rng(seed), []);
  if (!next) return day;
  const items = meal.items.map((it, i) => (i === index ? item(next, servingsFor(next, cur.calories)) : it));
  return { ...day, meals: day.meals.map((m) => (m.slot === slot ? { ...m, items } : m)) };
}

/** Change servings of one item (edit: "+" / "−"). */
export function setServings(foods: PlanFood[], day: PlanDay, slot: PlanSlot, index: number, servings: number): PlanDay {
  return {
    ...day,
    meals: day.meals.map((m) => {
      if (m.slot !== slot) return m;
      return {
        ...m,
        items: m.items.flatMap((it, i) => {
          if (i !== index) return [it];
          const f = foods.find((x) => x.id === it.foodId);
          if (!f || servings <= 0) return [];
          return [item(f, Math.min(10, servings))];
        }),
      };
    }),
  };
}

/** Step for "+" / "−": one piece, or half a bowl / plate. */
export const servingStep = (f: PlanFood) => (countable(f) ? 1 : 0.5);
