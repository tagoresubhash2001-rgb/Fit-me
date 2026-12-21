import { describe, expect, it } from 'vitest';
import { scanRow } from '../ScanFood';
import { quantityResult, unitOptionsFor, GENERIC_UNITS, type GenericUnit } from '../../../domain/quantity';
import { rowReady } from '../../../domain/foodReview';
import type { FoodItem } from '../../../domain/nutrition';

const labels = Object.fromEntries(GENERIC_UNITS.map((u) => [u, u])) as Record<GenericUnit, string>;
const range = (min: number, max: number) => ({ min, max });
const base = {
  name: 'Masala dosa',
  portion: '1 piece',
  grams: range(150, 210),
  calories: range(250, 330),
  proteinG: range(5, 8),
  carbsG: range(35, 45),
  fatG: range(9, 13),
  fiberG: range(2, 4),
};
const food = (id: string, name: string): FoodItem => ({ id, name, source: 'curated', per100g: { calories: 150, proteinG: 3.5, carbsG: 22, fatG: 5.5, fiberG: 1.8 }, servings: [] });
const masala = food('cur-in-masala-dosa', 'Masala dosa');
const plain = food('cur-in-dosa', 'Dosa');
const result = (row: ReturnType<typeof scanRow>, quantity: number) => quantityResult(row.food!.per100g, unitOptionsFor(row.food!, labels), { ...row.state, quantity });

describe('photo scan rows', () => {
  it('uses database values for a matched food, scaled to the corrected grams', () => {
    const row = scanRow({ ...base, confidence: 'high', match: masala, candidates: [masala] }, 0);
    expect(row.state.quantity).toBe(180);
    expect(result(row, 200).nutrients).toMatchObject({ calories: 300, proteinG: 7, carbsG: 44, fatG: 11 });
    expect(result(row, 62.5).grams).toBe(62.5);
  });
  it('without a match, scales the AI midpoint to the grams, as an estimate that must be confirmed', () => {
    const row = scanRow({ ...base, confidence: 'high', match: null }, 0);
    expect(row.food!.source).toBe('ai');
    expect(row.confirmed).toBe(false);
    expect(result(row, 90).nutrients.calories).toBe(Math.round(290 * (90 / 180)));
  });
  it('an unclear dish offers every candidate and cannot be saved until one is chosen', () => {
    for (const item of [
      { ...base, confidence: 'medium' as const, match: masala, candidates: [masala, plain] },
      { ...base, confidence: 'high' as const, alternatives: ['plain dosa'], match: masala, candidates: [masala, plain] },
    ]) {
      const row = scanRow(item, 0);
      expect(row.candidates.map((c) => c.id)).toEqual(['cur-in-masala-dosa', 'cur-in-dosa', 'name:Masala dosa']);
      const options = unitOptionsFor(row.food!, labels);
      expect(rowReady(row, options)).toBe(false);
      expect(rowReady({ ...row, confirmed: true }, options)).toBe(true);
    }
  });
  it('works with an older server that sends a single match', () => {
    expect(scanRow({ ...base, confidence: 'high', match: masala }, 0).confirmed).toBe(true);
  });
});
