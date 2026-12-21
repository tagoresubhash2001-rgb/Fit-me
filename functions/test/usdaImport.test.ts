import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { energyMismatch, fnddsFoods } from '../src/foods/catalog';
import { repairedMacros } from '../src/scripts/seed-foods';

const dir = mkdtempSync(join(tmpdir(), 'fndds-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const csv = (name: string, rows: string[][]) => writeFileSync(join(dir, name), rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n'));

/** Values of FDC 2709041, "Rice, brown, with peas, no added fat". */
csv('nutrient.csv', [
  ['id', 'name', 'unit_name', 'nutrient_nbr', 'rank'],
  ['1003', 'Protein', 'G', '203', ''],
  ['1004', 'Total lipid (fat)', 'G', '204', ''],
  ['1005', 'Carbohydrate, by difference', 'G', '205', ''],
  ['1008', 'Energy', 'KCAL', '208', ''],
  ['1079', 'Fiber, total dietary', 'G', '291', ''],
  ['2000', 'Total Sugars', 'G', '269', ''],
  ['1050', 'Carbohydrate, by summation', 'G', '205.2', ''],
  ['1063', 'Sugars, Total', 'G', '269.3', ''],
]);
csv('food_nutrient.csv', [['id', 'fdc_id', 'nutrient_id', 'amount'], ...[['203', '3.24'], ['204', '0.82'], ['205', '23.07'], ['208', '113'], ['291', '2.2'], ['269', '1.1']].map(([n, a], i) => [String(i), '2709041', n, a])]);
csv('food.csv', [['fdc_id', 'data_type', 'description', 'food_category_id'], ['2709041', 'survey_fndds_food', 'Rice, brown, with peas, no added fat', '1']]);
csv('food_portion.csv', [['id', 'fdc_id', 'portion_description', 'gram_weight'], ['1', '2709041', '1 cup', '196']]);
csv('wweia_food_category.csv', [['wweia_food_category', 'wweia_food_category_description'], ['1', 'Rice mixed dishes']]);

describe('USDA FNDDS import', () => {
  const [rice] = fnddsFoods(dir);
  it('reads carbohydrate and sugar although 205.2 and 269.3 are listed after 205 and 269', () => {
    expect(rice.per100g).toEqual({ calories: 113, proteinG: 3.2, carbsG: 23.1, fatG: 0.8, fiberG: 2.2 });
    expect(rice.micros.sugarG).toBe(1.1);
  });
  it('flags a dataset whose calories do not follow from its macros', () => {
    expect(energyMismatch([rice]).get(rice.dataset)).toBe(0);
    expect(energyMismatch([{ ...rice, per100g: { ...rice.per100g, carbsG: 0 } }]).get(rice.dataset)).toBe(1);
  });
  it('repairs only the known wrong stored value', () => {
    const wrong = { ...rice.per100g, carbsG: 0 };
    expect(repairedMacros(rice.dataset, wrong, rice.per100g)).toEqual(rice.per100g);
    expect(repairedMacros(rice.dataset, rice.per100g, rice.per100g)).toBeNull();
    expect(repairedMacros(rice.dataset, { ...wrong, calories: 90 }, rice.per100g)).toBeNull();
    expect(repairedMacros('USDA FoodData Central, SR Legacy', wrong, rice.per100g)).toBeNull();
    expect(repairedMacros(rice.dataset, undefined, rice.per100g)).toBeNull();
  });
});
