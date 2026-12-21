import type { Nutrients } from '../../domain/models';
import type { FoodItem } from '../../domain/nutrition';
import type { FoodSnapshot } from '../../domain/foodHistory';
import { densityFor, type quantityResult } from '../../domain/quantity';

const density = (f: FoodItem) => {
  const d = densityFor(f);
  return d ? { density: Math.round(d.gPerMl * 1000) / 1000 } : {};
};

/** Strips micronutrients for Free users before saving (Premium data is computed but not stored or shown). */
export function forPlan(n: Nutrients, premium: boolean): Nutrients {
  if (premium) return n;
  const { sugarG: _s, sodiumMg: _n, ...rest } = n;
  return rest;
}

/** What gets saved for a food and an amount: enough to show, edit and copy the entry later without the database. */
export function entryFor(food: FoodItem & { density?: number }, name: string, r: ReturnType<typeof quantityResult>, premium: boolean): FoodSnapshot {
  return {
    foodId: food.id.startsWith('name:') ? null : food.id,
    name,
    servingLabel: r.option.label,
    servings: r.quantity,
    grams: r.grams,
    nutrients: forPlan(r.nutrients, premium),
    foodSource: food.source,
    ...(food.imageUrl ? { imageUrl: food.imageUrl } : {}),
    per100g: forPlan(food.per100g, premium),
    unitId: r.option.id,
    unitGrams: r.option.grams,
    ...density(food),
    servingsOptions: food.servings.slice(0, 8).map(({ label, grams }) => ({ label, grams })),
  };
}

