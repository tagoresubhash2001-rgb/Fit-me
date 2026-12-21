import type { Nutrients } from './models';
import { scaleNutrients, type FoodItem } from './nutrition';

/**
 * Quantity units for food logging (owner correction 8). The food's own servings come first (exact grams from the
 * database). Household measures follow, converted with that food's own density: a cup of oil, of cooked rice and of
 * puffed rice do not weigh the same.
 */
export const GENERIC_UNITS = ['g', 'ml', 'serving', 'piece', 'katori', 'bowl', 'glass', 'cup', 'tbsp', 'tsp', 'slice', 'custom'] as const;
export type GenericUnit = (typeof GENERIC_UNITS)[number];

/** Volume of each household measure in ml. */
export const VOLUME_ML = { ml: 1, katori: 150, bowl: 250, glass: 250, cup: 240, tbsp: 15, tsp: 5 } as const;
type VolumeUnit = keyof typeof VOLUME_ML;
const SLICE_GRAMS = 30;

export interface UnitOption {
  id: string;
  label: string;
  grams: number;
  approximate: boolean;
}

export type UnitFood = Pick<FoodItem, 'servings'> & Partial<Pick<FoodItem, 'name' | 'category'>> & { density?: number };

export const MULTIPLIERS = [0.5, 1, 1.5, 2] as const;

/** Reads "1 cup", "2 tablespoons", "1 fl oz" or "250 ml" from a serving label, in ml. */
function servingVolume(label: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)?\s*(cups?\b|tbsps?\b|tablespoons?\b|tsps?\b|teaspoons?\b|fl\.? ?oz\b|ml\b)/i.exec(label);
  if (!m) return null;
  const n = m[1] ? Number(m[1]) : 1;
  const u = m[2].toLowerCase();
  const ml = u.startsWith('cup') ? 240 : u.startsWith('tb') || u.startsWith('tablespoon') ? 15 : u.startsWith('ts') || u.startsWith('teaspoon') ? 5 : u.startsWith('fl') ? 29.57 : 1;
  return n > 0 ? n * ml : null;
}

/**
 * Grams per ml by kind of food, for foods without a volume serving of their own. The numbers are the median "1 cup"
 * weights in USDA FoodData Central (SR Legacy and FNDDS food_portion) divided by 240 ml, so they are averages for the
 * kind of food and every unit built on them is marked approximate. The first matching rule wins.
 */
const DENSITY_RULES: Array<[RegExp, number]> = [
  [/\b(ghee|oil|butter|vanaspati|margarine)\b/i, 0.92],
  [/\b(honey|syrup|jaggery syrup)\b/i, 1.41],
  [/\b(sugar|jaggery)\b/i, 0.83],
  [/\b(puffed|popcorn|chips|murmura|cornflakes|breakfast cereal)\b/i, 0.13],
  [/\b(flour|atta|maida|besan)\b/i, 0.52],
  [/\b(oats?|rice flakes|poha)\b.*\b(dry|raw|flakes)\b|rice flakes/i, 0.35],
  [/\b(milk|juice|tea|coffee|buttermilk|lassi|water|soup|rasam|charu|saaru|drink|beverages?|shake|smoothie|soda|beer|wine)\b/i, 1.02],
  [/\b(curd|yogurt|yoghurt|kheer|payasam|raita|porridge|sambar|kuzhambu|pulusu|kadhi)\b/i, 1.02],
  [/\b(chutneys?|pachadi|pickles?|sauces?|dips?|thokku)\b/i, 1.02],
  [/\b(nuts?|seeds|peanuts?|cashew|almonds?)\b/i, 0.58],
  [/\b(rice|biryani|pulao|pulihora|bath|khichdi|pongal|upma)\b/i, 0.68],
  [/\b(dals?|pappu|lentils?|beans|peas|legumes?|pulses?)\b/i, 0.77],
  [/\b(curry|curries|kura|kootu|gravy|masala|stew|avial)\b/i, 0.94],
  [/\b(leafy|leaves|lettuce)\b/i, 0.21],
  [/\b(salads?|poriyal|thoran|vegetables?|fruits?|fry|vepudu)\b/i, 0.63],
  [/\b(cereals?|millets?)\b/i, 0.77],
];
const VOLUME_FALLBACK = 1;
/** Eaten by the piece: a "cup of idli" or "ml of roti" means nothing, so volume units are not offered. */
const BY_THE_PIECE = /\b(1 piece|1 slice|1 roll|1 ball|ముక్క)\b/i;

/** Grams per ml of a food: from its own cup or spoon serving when it has one, else from its kind. */
export function densityFor(food: UnitFood): { gPerMl: number; exact: boolean } | null {
  if (food.density && food.density > 0) return { gPerMl: food.density, exact: false };
  for (const s of food.servings) {
    const ml = servingVolume(s.label);
    if (ml) return { gPerMl: s.grams / ml, exact: true };
  }
  if (food.servings[0] && BY_THE_PIECE.test(food.servings[0].label)) return null;
  const text = `${food.name ?? ''} ${food.category ?? ''}`;
  const rule = DENSITY_RULES.find(([re]) => re.test(text));
  return { gPerMl: rule ? rule[1] : VOLUME_FALLBACK, exact: false };
}

const OWN_UNIT: Array<[GenericUnit, RegExp]> = [
  ['katori', /katori/i],
  ['bowl', /\bbowl\b/i],
  ['glass', /\b(glass|tumbler)\b/i],
  ['cup', /\bcup\b/i],
  ['tbsp', /\b(tbsp|tablespoon)s?\b/i],
  ['tsp', /\b(tsp|teaspoon)s?\b/i],
  ['slice', /\bslice\b/i],
];
const r1 = (n: number) => Math.round(n * 10) / 10;

/** All unit options for a food: its own servings, then the household units its own servings do not already cover. */
export function unitOptionsFor(food: UnitFood, labels: Record<GenericUnit, string>, language = 'en'): UnitOption[] {
  const own: UnitOption[] = food.servings.map((s, i) => ({ id: `own-${i}`, label: s.labels?.[language] ?? s.label, grams: s.grams, approximate: false }));
  // "1 cup" of the food's own covers "cup"; "1 katori (small bowl)" covers katori but not the bigger bowl.
  const covered = new Set(food.servings.flatMap((s) => OWN_UNIT.filter(([, re]) => /^\s*1\b/.test(s.label) && re.test(s.label)).slice(0, 1).map(([u]) => u)));
  const first = food.servings[0]?.grams;
  const piece = food.servings.find((s) => /piece|ముక్క|पीस|துண்டு/i.test(s.label))?.grams;
  const density = densityFor(food);
  const generic: UnitOption[] = GENERIC_UNITS.flatMap((u): UnitOption[] => {
    if (covered.has(u)) return [];
    if (u === 'g') return [{ id: u, label: labels[u], grams: 1, approximate: false }];
    if (u === 'serving') return first ? [{ id: u, label: labels[u], grams: first, approximate: false }] : [{ id: u, label: labels[u], grams: 100, approximate: true }];
    // A piece is offered only when the food says what one weighs.
    if (u === 'piece') return piece ? [{ id: u, label: labels[u], grams: piece, approximate: false }] : [];
    if (u === 'slice') return [{ id: u, label: labels[u], grams: SLICE_GRAMS, approximate: true }];
    // Grams of one custom portion are typed by the user; see QuantityState.customGrams.
    if (u === 'custom') return [{ id: u, label: labels[u], grams: first ?? 100, approximate: false }];
    return density ? [{ id: u, label: labels[u], grams: Math.round(VOLUME_ML[u as VolumeUnit] * density.gPerMl * 100) / 100, approximate: !density.exact }] : [];
  });
  return [...own, ...generic];
}

const isWeight = (unitId: string) => unitId === 'g' || unitId === 'ml';

export function gramsFor(quantity: number, option: Pick<UnitOption, 'grams'>): number {
  return Math.max(0, quantity) * option.grams;
}

export function nutrientsFor(per100g: Nutrients, quantity: number, option: Pick<UnitOption, 'grams'>): Nutrients {
  return scaleNutrients(per100g, gramsFor(quantity, option));
}

/** Step of the − and + buttons: grams and ml move in 10s, everything else in halves. Typing is not tied to it. */
export const stepFor = (unitId: string) => (isWeight(unitId) ? 10 : 0.5);
/** Decimals a typed amount may have. */
export const decimalsFor = (unitId: string) => (isWeight(unitId) ? 1 : 2);
/** Smallest amount that can be typed. */
export const minFor = (unitId: string) => (isWeight(unitId) ? 0.1 : 0.01);
export const MAX_GRAMS = 5000;
/** Largest amount: 5 kg of food, in the unit. */
export const maxFor = (option: Pick<UnitOption, 'id' | 'grams'>) => Math.max(1, Math.floor(MAX_GRAMS / option.grams));

/** Keeps a typed amount inside the limits and to the unit's decimals. It never rounds to the button step. */
export function clampQuantity(q: number, option: Pick<UnitOption, 'id' | 'grams'>): number {
  const f = 10 ** decimalsFor(option.id);
  return Math.min(maxFor(option), Math.max(minFor(option.id), Math.round(q * f) / f));
}

export interface QuantityState {
  unitId: string;
  quantity: number | '';
  /** Exact grams behind the shown quantity after a unit change, so 100 g → cups → g is still 100 g. */
  exactGrams?: number;
  /** Weight of one custom portion. */
  customGrams?: number | '';
}

/** The chosen unit with the user's own weight applied when it is the custom one. */
export function resolveOption(options: UnitOption[], s: QuantityState): UnitOption {
  const o = options.find((x) => x.id === s.unitId) ?? options[0];
  return o.id === 'custom' && typeof s.customGrams === 'number' && s.customGrams > 0 ? { ...o, grams: s.customGrams } : o;
}

/** Changes the unit without changing how much food it is. */
export function switchUnit(options: UnitOption[], s: QuantityState, unitId: string): QuantityState {
  const from = resolveOption(options, s);
  const base: QuantityState = { ...s, unitId, ...(unitId === 'custom' && !s.customGrams ? { customGrams: options.find((o) => o.id === 'custom')?.grams } : {}) };
  const to = resolveOption(options, base);
  if (s.quantity === '') return { ...base, exactGrams: undefined };
  const grams = s.exactGrams ?? gramsFor(s.quantity, from);
  return { ...base, quantity: clampQuantity(grams / to.grams, to), exactGrams: grams };
}

/** What will be logged for the chosen amount. The same numbers are shown and saved. */
export function quantityResult(per100g: Nutrients, options: UnitOption[], s: QuantityState) {
  const option = resolveOption(options, s);
  const q = typeof s.quantity === 'number' && s.quantity > 0 ? s.quantity : 0;
  const valid = q > 0 && (option.id !== 'custom' || (typeof s.customGrams === 'number' && s.customGrams > 0));
  const grams = valid ? Math.min(MAX_GRAMS, s.exactGrams ?? gramsFor(q, option)) : 0;
  return { option, quantity: valid ? q : 0, grams: r1(grams), nutrients: scaleNutrients(per100g, grams) };
}

/**
 * Options for editing a saved entry: the unit it was logged with keeps the weight it had then, even if the food's
 * servings or density changed later, so opening and saving an entry never alters its nutrition.
 */
export function withLoggedUnit(options: UnitOption[], log: { unitId?: string; unitGrams?: number; servingLabel: string }): UnitOption[] {
  if (!log.unitId || !log.unitGrams || log.unitId === 'custom') return options;
  const logged = options.find((o) => o.id === log.unitId);
  if (logged) return logged.grams === log.unitGrams ? options : options.map((o) => (o === logged ? { ...o, grams: log.unitGrams! } : o));
  return [{ id: log.unitId, label: log.servingLabel, grams: log.unitGrams, approximate: true }, ...options];
}
