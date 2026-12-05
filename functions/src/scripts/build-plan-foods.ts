/**
 * Writes the meal planner's food set (src/data/planFoods.json) from the built catalogue (scripts/build-foods.ts
 * --out catalog.json). Only FitMe standard recipes (ids "dish-*") are used: their nutrition is computed from
 * IFCT 2017 / USDA ingredient values, and their diet, allergen and budget tags come from the ingredient list.
 *   node lib/scripts/build-plan-foods.js --catalog catalog.json --out ../src/data/planFoods.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { DISHES } from '../foods/dishes';
import { allergensOf, dietClass, isBudget, isJain, mainIngredients, planRole, planSlots } from '../foods/planTags';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) throw new Error(`--${name} is required`);
  return process.argv[i + 1];
};

interface Cat {
  id: string;
  per100g: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number };
  servings: Array<{ label: string; labels?: Record<string, string>; grams: number }>;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

function main() {
  const catalog = new Map((JSON.parse(readFileSync(arg('catalog'), 'utf8')) as Cat[]).map((f) => [f.id, f]));
  const out = [];
  for (const d of DISHES) {
    const role = planRole(d.category, d.id);
    if (!role) continue;
    const c = catalog.get(`dish-${d.id}`);
    if (!c) throw new Error(`dish-${d.id} missing from the catalogue: rebuild it first`);
    const s = c.servings[0];
    const f = s.grams / 100;
    out.push({
      id: `dish-${d.id}`,
      name: d.name,
      ...(d.names ? { names: d.names } : {}),
      cuisine: d.cuisine,
      category: d.category,
      countries: d.countries,
      role,
      slots: planSlots(d.category, role),
      serving: { label: s.label, ...(s.labels ? { labels: s.labels } : {}), grams: s.grams },
      perServing: {
        calories: Math.round(c.per100g.calories * f),
        proteinG: r1(c.per100g.proteinG * f),
        carbsG: r1(c.per100g.carbsG * f),
        fatG: r1(c.per100g.fatG * f),
        fiberG: r1(c.per100g.fiberG * f),
      },
      diet: dietClass(d.recipe),
      allergens: allergensOf(d.recipe),
      budget: isBudget(d.recipe),
      jain: isJain(d.recipe),
      ingredients: mainIngredients(d.recipe),
    });
  }
  writeFileSync(arg('out'), JSON.stringify(out, null, 0) + '\n');
  console.log(`wrote ${out.length} plan foods`);
}

main();
