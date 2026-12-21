import type { Nutrients } from './models';
import { foldWord, normalize, type FoodItem } from './nutrition';
import { quantityResult, type QuantityState, type UnitOption } from './quantity';
import type { SpokenUnit } from './voiceFood';

/** One food found in a photo or a spoken sentence, waiting for the person to check it. */
export interface ReviewRow {
  key: string;
  /** What was heard or seen. */
  heard: string;
  /** Null when nothing in the food database fits: the row cannot be saved until a food is chosen. */
  food: FoodItem | null;
  candidates: FoodItem[];
  /** False while it is unclear which food is meant. Nothing unconfirmed is ever saved. */
  confirmed: boolean;
  /** False when no amount was said, so the default amount needs a look. */
  amountKnown: boolean;
  state: QuantityState;
  keep: boolean;
}

const key = (s: string) => normalize(s).split(' ').filter(Boolean).map(foldWord).join(' ');

/** The food is called exactly what was said, in any language or by a known other name. */
export function isExactName(food: Pick<FoodItem, 'name' | 'names' | 'aliases'>, said: string): boolean {
  const want = key(said);
  return !!want && [food.name, ...Object.values(food.names ?? {}), ...(food.aliases ?? [])].some((n) => key(n) === want);
}

const LABEL: Partial<Record<SpokenUnit, RegExp>> = {
  cup: /\bcup\b/i,
  bowl: /\bbowl\b/i,
  katori: /katori/i,
  glass: /\b(glass|tumbler)\b/i,
  tbsp: /\b(tbsp|tablespoon)/i,
  tsp: /\b(tsp|teaspoon)/i,
  slice: /\bslice\b/i,
  piece: /piece/i,
};

/** The spoken amount in this food's own units. Without a unit ("two idli") it counts the food's usual serving. */
export function spokenAmount(options: UnitOption[], quantity: number | null, unit: SpokenUnit | null): QuantityState {
  const own = options.filter((o) => o.id.startsWith('own-'));
  const re = unit ? LABEL[unit] : undefined;
  // "2 piece" of a food whose serving is "1 piece" uses that serving; its weight comes from the food database.
  const found = unit ? (re && own.find((o) => /^\s*1\b/.test(o.label) && re.test(o.label))) || options.find((o) => o.id === unit) : undefined;
  const option = found ?? own[0] ?? options.find((o) => o.id === 'serving') ?? options[0];
  return { unitId: option.id, quantity: quantity ?? 1 };
}

export const rowReady = (r: ReviewRow, options: UnitOption[]): boolean => r.keep && r.confirmed && !!r.food && quantityResult(r.food.per100g, options, r.state).quantity > 0;

/** Rows the person kept but has not settled yet: saving waits for these. */
export const unsettled = (rows: ReviewRow[]): ReviewRow[] => rows.filter((r) => r.keep && (!r.confirmed || !r.food));

/** An AI portion estimate as a food, so its amount can be edited like any other. Clearly marked source "ai". */
export function estimateAsFood(e: { name: string; localName?: string; portion: string; grams: { min: number; max: number } } & Record<'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG', { min: number; max: number }>): FoodItem {
  const mid = (r: { min: number; max: number }) => (r.min + r.max) / 2;
  const grams = mid(e.grams) || 100;
  const per = (r: { min: number; max: number }) => (mid(r) * 100) / grams;
  const per100g: Nutrients = { calories: per(e.calories), proteinG: per(e.proteinG), carbsG: per(e.carbsG), fatG: per(e.fatG), fiberG: per(e.fiberG) };
  return { id: `name:${e.name}`, name: e.localName || e.name, source: 'ai', per100g, servings: [{ label: e.portion, grams: Math.round(grams * 10) / 10 }] };
}
