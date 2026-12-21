import type { FoodLog, MealSlot, Nutrients } from './models';
import type { FoodItem } from './nutrition';

/**
 * Food history: what the user ate before, worked out from their own food log. Nothing is stored twice; Recent,
 * Frequent and "copy a meal" are views of the same entries. Copies are always new entries.
 */

/** A meal of the user's own ("Pre-workout"), next to the built-in slots. Stored in the profile. */
export interface CustomMeal {
  id: string;
  name: string;
}
export const MAX_CUSTOM_MEALS = 6;

/** Where an entry goes: a built-in slot, or the user's own meal (kept as slot "other" plus its id and name). */
export interface MealTarget {
  slot: MealSlot;
  mealId?: string;
  mealName?: string;
}
export const targetKey = (t: Pick<MealTarget, 'slot' | 'mealId'>) => (t.mealId ? `meal:${t.mealId}` : t.slot);
export const targetFields = (t: MealTarget): MealTarget => (t.mealId ? { slot: 'other', mealId: t.mealId, mealName: t.mealName ?? '' } : { slot: t.slot });

/** Every meal on the food page, in order. An entry whose own meal was removed later shows under "Other". */
export function mealSections(slots: MealSlot[], custom: CustomMeal[]): MealTarget[] {
  return [...slots.filter((s) => s !== 'other').map((slot) => ({ slot })), ...custom.map((m) => ({ slot: 'other' as const, mealId: m.id, mealName: m.name })), { slot: 'other' as const }];
}
export function entriesOf<T extends Pick<FoodLog, 'slot' | 'mealId'>>(logs: T[], target: MealTarget, custom: CustomMeal[]): T[] {
  const known = new Set(custom.map((m) => m.id));
  return logs.filter((l) => (target.mealId ? l.mealId === target.mealId : l.slot === target.slot && (l.slot !== 'other' || !l.mealId || !known.has(l.mealId))));
}

type Entry = FoodLog & { id: string; date: string };
/** Entries without a food id (typed by hand) are the same food when the name is the same. */
export const foodKey = (l: Pick<FoodLog, 'foodId' | 'name'>) => l.foodId ?? `name:${l.name.trim().toLowerCase()}`;
const newestFirst = (a: Entry, b: Entry) => b.date.localeCompare(a.date) || (b.timeMinutes ?? 0) - (a.timeMinutes ?? 0);

export interface HistoryFood {
  key: string;
  last: Entry;
  times: number;
}

function byFood(logs: Entry[]): HistoryFood[] {
  const map = new Map<string, HistoryFood>();
  for (const l of [...logs].sort(newestFirst)) {
    const k = foodKey(l);
    const h = map.get(k);
    if (h) h.times++;
    else map.set(k, { key: k, last: l, times: 1 });
  }
  return [...map.values()];
}

/** Each food once, the latest first, with the amount used last time. */
export const recentFoods = (logs: Entry[], max = 20): HistoryFood[] => byFood(logs).slice(0, max);

/** Foods eaten at least twice, the most often eaten first. */
export const frequentFoods = (logs: Entry[], max = 20): HistoryFood[] =>
  byFood(logs)
    .filter((h) => h.times >= 2)
    .sort((a, b) => b.times - a.times || newestFirst(a.last, b.last))
    .slice(0, max);

export interface PastMeal extends MealTarget {
  key: string;
  date: string;
  items: Entry[];
}

/** Meals eaten before a day, the latest first (one per day and meal). */
export function pastMeals(logs: Entry[], before: string, max = 30): PastMeal[] {
  const map = new Map<string, PastMeal>();
  for (const l of logs) {
    if (l.date >= before) continue;
    const key = `${l.date}|${targetKey(l)}`;
    const m = map.get(key) ?? { key, date: l.date, ...targetFields(l), items: [] };
    m.items.push(l);
    map.set(key, m);
  }
  const time = (m: PastMeal) => Math.max(...m.items.map((i) => i.timeMinutes ?? 0));
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date) || time(b) - time(a)).slice(0, max);
}

export interface PastDay {
  date: string;
  items: Entry[];
}
export function pastDays(logs: Entry[], before: string, max = 14): PastDay[] {
  const map = new Map<string, Entry[]>();
  for (const l of logs) if (l.date < before) map.set(l.date, [...(map.get(l.date) ?? []), l]);
  return [...map.entries()].map(([date, items]) => ({ date, items })).sort((a, b) => b.date.localeCompare(a.date)).slice(0, max);
}

/** Fields that describe the food and the amount, and nothing about when, where or by whom it was logged. */
const FOOD_FIELDS = ['foodId', 'name', 'servingLabel', 'servings', 'grams', 'nutrients', 'foodSource', 'per100g', 'unitId', 'unitGrams', 'density', 'servingsOptions', 'imageUrl'] as const;
export type FoodSnapshot = Pick<FoodLog, (typeof FOOD_FIELDS)[number]>;
export function snapshot(l: FoodSnapshot): FoodSnapshot {
  return Object.fromEntries(FOOD_FIELDS.filter((k) => l[k] !== undefined).map((k) => [k, structuredClone(l[k])])) as unknown as FoodSnapshot;
}

/** A new entry with the same food and amount in another meal (or the same one when no target is given). */
export function copyOf(l: Entry | (FoodSnapshot & Partial<MealTarget>), target?: MealTarget): FoodSnapshot & MealTarget {
  return { ...snapshot(l), ...targetFields(target ?? { slot: l.slot ?? 'other', mealId: l.mealId, mealName: l.mealName }) };
}

/** Per-100 g values of an entry; entries saved before units existed have them worked out from their weight. */
export function per100Of(l: Pick<FoodLog, 'per100g' | 'grams' | 'nutrients'>): Nutrients | null {
  if (l.per100g) return l.per100g;
  if (!l.grams || l.grams <= 0) return null;
  const f = 100 / l.grams;
  return Object.fromEntries(Object.entries(l.nutrients).map(([k, v]) => [k, (v as number) * f])) as Nutrients;
}

/** The food behind an entry, so the amount can be changed before logging it again. Null when its weight is unknown. */
export function foodFromLog(l: FoodSnapshot): (FoodItem & { density?: number }) | null {
  const per100g = per100Of(l);
  if (!per100g) return null;
  return {
    id: l.foodId ?? foodKey(l),
    name: l.name,
    source: (l.foodSource as FoodItem['source']) ?? 'custom',
    per100g,
    servings: l.servingsOptions?.length ? l.servingsOptions : l.grams && l.servings ? [{ label: l.servingLabel, grams: l.grams / l.servings }] : [],
    ...(l.density ? { density: l.density } : {}),
    ...(l.imageUrl ? { imageUrl: l.imageUrl } : {}),
  };
}

/** "133.5 g", "1 piece" or "2 × 1 piece": how a logged amount is shown everywhere. `n` formats numbers in the user's language. */
export function amountText(e: Pick<FoodSnapshot, 'servings' | 'servingLabel' | 'unitId'>, n: (v: number, digits?: number) => string): string {
  if (e.unitId === 'g' || e.unitId === 'ml') return `${n(e.servings, 1)} ${e.servingLabel}`;
  return e.servings === 1 ? e.servingLabel : `${n(e.servings, 2)} × ${e.servingLabel}`;
}
