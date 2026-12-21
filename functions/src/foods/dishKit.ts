import type { Ingredient } from './ingredients';

/** Types and building blocks shared by the recipe files (dishes.ts, regional.ts). */
export type Unit = 'piece' | 'plate' | 'bowl' | 'katori' | 'cup' | 'glass' | 'slice' | 'serving' | 'roll';
export interface Dish {
  id: string;
  name: string;
  aliases: string[];
  names?: Partial<Record<'te' | 'hi' | 'ta' | 'ar' | 'es' | 'pt' | 'fr' | 'de' | 'id', string>>;
  cuisine: string;
  category: string;
  countries: string[];
  unit: Unit;
  grams: number;
  recipe: Partial<Record<Ingredient, number>>;
  /** How it is prepared, only where the name alone does not say it. */
  method?: string;
  /** Weight basis of the values. Recipes are "cooked" unless the dish is served uncooked. */
  state?: 'cooked' | 'raw';
}

export type R = Dish['recipe'];
export const IN = ['IN'];
export const SI = 'South Indian';
export const AT = 'Andhra and Telangana';
export const NI = 'North Indian';
export const ST = 'Indian street food';
export const SW = 'Indian sweets';
export const BV = 'Beverages';

export function d(
  id: string,
  name: string,
  aliases: string[],
  cuisine: string,
  category: string,
  countries: string[],
  unit: Unit,
  grams: number,
  recipe: R,
  names?: Dish['names'],
  more: Pick<Dish, 'method' | 'state'> = {},
): Dish {
  return { id, name, aliases, names, cuisine, category, countries, unit, grams, recipe, ...more };
}

// Reusable recipe bases (per serving).
export const dosaBatter = (rice = 24, urad = 8): R => ({ rice, uradDal: urad, salt: 0.6 });
export const idliBatter: R = { parboiledRice: 11, uradDal: 4, salt: 0.3 };
export const tempering: R = { oil: 3, mustardSeeds: 0.5, curryLeaves: 0.5 };
export const masalaAloo: R = { potato: 60, onion: 15, oil: 3, greenChilli: 1, turmeric: 0.2, salt: 0.6 };
export const plus = (...parts: R[]): R => {
  const out: R = {};
  for (const p of parts) for (const [k, v] of Object.entries(p) as Array<[Ingredient, number]>) out[k] = (out[k] ?? 0) + v;
  return out;
};
