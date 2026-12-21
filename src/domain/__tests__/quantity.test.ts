import { describe, expect, it } from 'vitest';
import { GENERIC_UNITS, densityFor, quantityResult, switchUnit, unitOptionsFor, withLoggedUnit, type QuantityState } from '../quantity';
import { isUncooked } from '../nutrition';

const labels = Object.fromEntries(GENERIC_UNITS.map((u) => [u, u])) as Record<(typeof GENERIC_UNITS)[number], string>;
const per100g = { calories: 200, proteinG: 10, carbsG: 20, fatG: 5, fiberG: 2 };
const curry = { name: 'Tomato curry', category: 'Curries', servings: [{ label: '1 katori (small bowl)', grams: 150 }] };
const grams = (food: Parameters<typeof unitOptionsFor>[0], unit: string) => unitOptionsFor(food, labels).find((o) => o.id === unit)?.grams;

describe('every unit gives the right weight', () => {
  it.each([
    ['g', 250, 250],
    ['ml', 100, 94],
    ['serving', 1.5, 225],
    ['own-0', 2, 300],
    ['bowl', 1, 235],
    ['glass', 1, 235],
    ['cup', 1, 225.6],
    ['tbsp', 2, 28.2],
    ['tsp', 1, 4.7],
    ['slice', 1, 30],
  ])('%s x %d of a curry', (unitId, quantity, expected) => {
    const r = quantityResult(per100g, unitOptionsFor(curry, labels), { unitId, quantity });
    expect(r.grams).toBeCloseTo(expected, 5);
    expect(r.nutrients.calories).toBe(Math.round(expected * 2));
  });
  it('a custom portion uses the weight the user gives', () => {
    const o = unitOptionsFor(curry, labels);
    expect(quantityResult(per100g, o, { unitId: 'custom', quantity: 2, customGrams: 85.5 }).grams).toBe(171);
    expect(quantityResult(per100g, o, { unitId: 'custom', quantity: 2, customGrams: '' }).quantity).toBe(0);
  });
  it.each([0.25, 0.5, 1.5, 2.75, 0.01])('decimal amount %d is not rounded', (q) => {
    const r = quantityResult(per100g, unitOptionsFor(curry, labels), { unitId: 'own-0', quantity: q });
    expect(r.quantity).toBe(q);
    expect(r.grams).toBeCloseTo(q * 150, 1);
  });
});

describe('densities depend on the food', () => {
  it('uses the food own cup or spoon first', () => {
    expect(densityFor({ name: 'Yogurt', servings: [{ label: '1 cup', grams: 245 }] })).toEqual({ gPerMl: 245 / 240, exact: true });
    expect(grams({ name: 'Honey', servings: [{ label: '1 tbsp', grams: 21 }] }, 'cup')).toBe(336);
    // The food's own cup replaces the general one instead of appearing twice with another weight.
    const rice = unitOptionsFor({ name: 'White rice (cooked)', category: 'Rice dishes', servings: [{ label: '1 cup', grams: 160 }] }, labels);
    expect(rice.filter((o) => /cup/.test(o.label))).toHaveLength(1);
  });
  it('a cup of oil, rice and puffed rice weigh differently', () => {
    expect(grams({ name: 'Groundnut oil', servings: [] }, 'cup')).toBeCloseTo(220.8);
    expect(grams({ name: 'Lemon rice', servings: [] }, 'cup')).toBeCloseTo(163.2);
    expect(grams({ name: 'Rice puffed', servings: [] }, 'cup')).toBeCloseTo(31.2);
    expect(grams({ name: 'Honey', servings: [] }, 'tbsp')).toBeCloseTo(21.15);
  });
  it('foods eaten by the piece offer no volume', () => {
    const o = unitOptionsFor({ name: 'Idli', servings: [{ label: '1 piece', grams: 40 }] }, labels).map((x) => x.id);
    for (const u of ['ml', 'cup', 'bowl', 'tbsp']) expect(o).not.toContain(u);
    for (const u of ['g', 'piece', 'serving', 'custom']) expect(o).toContain(u);
  });
});

describe('changing the unit keeps the amount of food', () => {
  it('round trips through every unit without drift', () => {
    const o = unitOptionsFor(curry, labels);
    let s: QuantityState = { unitId: 'g', quantity: 100 };
    for (const u of ['cup', 'tsp', 'own-0', 'custom', 'bowl', 'g']) {
      s = switchUnit(o, s, u);
      expect(quantityResult(per100g, o, s).nutrients.calories, u).toBe(200);
    }
    expect(s.quantity).toBe(100);
  });
  it('never exceeds 5 kg', () => {
    const o = unitOptionsFor(curry, labels);
    expect(quantityResult(per100g, o, { unitId: 'own-0', quantity: 999 }).grams).toBe(5000);
  });
});

describe('editing a saved entry', () => {
  it('keeps the weight the unit had when it was logged', () => {
    const o = withLoggedUnit(unitOptionsFor(curry, labels), { unitId: 'cup', unitGrams: 240, servingLabel: 'cup' });
    expect(quantityResult(per100g, o, { unitId: 'cup', quantity: 1 }).nutrients.calories).toBe(480);
    const idli = unitOptionsFor({ name: 'Idli', servings: [{ label: '1 piece', grams: 40 }] }, labels);
    expect(withLoggedUnit(idli, { unitId: 'cup', unitGrams: 240, servingLabel: 'cup' })[0]).toMatchObject({ id: 'cup', grams: 240 });
  });
});

describe('raw and cooked', () => {
  it('flags dry grains and pulses only', () => {
    expect(isUncooked({ name: 'Rice, raw, milled', category: 'Cereals and Millets' })).toBe(true);
    expect(isUncooked({ name: 'Red gram, dal', category: 'Grain Legumes' })).toBe(true);
    expect(isUncooked({ name: 'Rice, white, long-grain, regular, cooked', category: 'Cereal Grains and Pasta' })).toBe(false);
    expect(isUncooked({ name: 'White rice (cooked)', category: 'Rice dishes', state: 'cooked' })).toBe(false);
    expect(isUncooked({ name: 'Apple, raw', category: 'Fruits' })).toBe(false);
  });
});
