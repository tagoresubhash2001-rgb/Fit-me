import { describe, expect, it } from 'vitest';
import { copyOf, entriesOf, foodFromLog, frequentFoods, mealSections, pastDays, pastMeals, recentFoods, snapshot, targetFields, targetKey } from '../foodHistory';
import { MEAL_SLOTS, FoodLog, type FoodLog as Log } from '../models';

const log = (id: string, date: string, slot: Log['slot'], name: string, extra: Partial<Log> = {}): Log & { id: string; date: string } => ({
  id, uid: 'u', date, tz: 'Asia/Kolkata', source: 'manual', status: 'active', slot, foodId: `f-${name}`, name,
  servingLabel: '1 piece', servings: 2, grams: 80, nutrients: { calories: 108, proteinG: 3.6, carbsG: 22.4, fatG: 0.3, fiberG: 1 },
  per100g: { calories: 135, proteinG: 4.5, carbsG: 28, fatG: 0.4, fiberG: 1.2 }, unitId: 'own-0', unitGrams: 40, timeMinutes: 480, ...extra,
});
const logs = [
  log('1', '2026-12-20', 'breakfast', 'Idli'),
  log('2', '2026-12-20', 'breakfast', 'Sambar', { timeMinutes: 482 }),
  log('3', '2026-12-20', 'dinner', 'Chapati', { timeMinutes: 1200 }),
  log('4', '2026-12-19', 'breakfast', 'Idli', { servings: 3, grams: 120 }),
  log('5', '2026-12-18', 'lunch', 'Curd rice', { timeMinutes: 800 }),
  log('6', '2026-12-21', 'breakfast', 'Idli', { servings: 4, grams: 160 }),
];

describe('recent and frequent foods', () => {
  it('recent lists each food once, latest first, with the last amount', () => {
    const r = recentFoods(logs);
    expect(r.map((x) => x.last.name)).toEqual(['Idli', 'Chapati', 'Sambar', 'Curd rice']);
    expect(r[0]).toMatchObject({ times: 3, last: { servings: 4 } });
  });
  it('frequent needs two or more and sorts by count', () => {
    expect(frequentFoods(logs).map((x) => [x.last.name, x.times])).toEqual([['Idli', 3]]);
  });
  it('foods typed by hand are matched by name', () => {
    expect(recentFoods([log('a', '2026-12-20', 'lunch', 'My mix', { foodId: null }), log('b', '2026-12-19', 'lunch', 'my mix ', { foodId: null })])).toHaveLength(1);
  });
});

describe('copying', () => {
  it('past meals group by day and meal, before the open day only', () => {
    const m = pastMeals(logs, '2026-12-21');
    expect(m.map((x) => [x.date, x.slot, x.items.length])).toEqual([['2026-12-20', 'dinner', 1], ['2026-12-20', 'breakfast', 2], ['2026-12-19', 'breakfast', 1], ['2026-12-18', 'lunch', 1]]);
  });
  it('past days hold every food of the day', () => {
    expect(pastDays(logs, '2026-12-21')[0]).toMatchObject({ date: '2026-12-20', items: { length: 3 } });
  });
  it('a copy is a new entry: no id, owner, date or status of the original, and changing it leaves the original alone', () => {
    const c = copyOf(logs[0], { slot: 'dinner' });
    for (const k of ['id', 'uid', 'date', 'status', 'source', 'createdAt', 'timeMinutes']) expect(c).not.toHaveProperty(k);
    expect(c).toMatchObject({ slot: 'dinner', name: 'Idli', servings: 2, grams: 80, unitId: 'own-0' });
    c.nutrients.calories = 1;
    expect(logs[0].nutrients.calories).toBe(108);
  });
  it('a saved meal keeps units and per-100 g values, so its foods stay editable', () => {
    expect(snapshot(logs[0])).toMatchObject({ per100g: { calories: 135 }, unitId: 'own-0', unitGrams: 40 });
  });
  it('the food can be rebuilt from an entry, also from old ones without per-100 g values', () => {
    expect(foodFromLog(logs[0])!.per100g.calories).toBe(135);
    const old = foodFromLog({ ...snapshot(logs[0]), per100g: undefined, servingsOptions: undefined })!;
    expect(old.per100g.calories).toBe(135);
    expect(old.servings).toEqual([{ label: '1 piece', grams: 40 }]);
    expect(foodFromLog({ ...snapshot(logs[0]), per100g: undefined, grams: null })).toBeNull();
  });
});

describe('own meals', () => {
  const custom = [{ id: 'm1', name: 'Pre-workout' }];
  const sections = mealSections(MEAL_SLOTS, custom);
  it('come after the built-in meals, before Other', () => {
    expect(sections.map(targetKey)).toEqual(['breakfast', 'morning_snack', 'lunch', 'evening_snack', 'dinner', 'meal:m1', 'other']);
  });
  it('are saved as slot other with their name, which older versions still show', () => {
    const f = targetFields(sections[5]);
    expect(f).toEqual({ slot: 'other', mealId: 'm1', mealName: 'Pre-workout' });
    expect(FoodLog.safeParse({ ...log('9', '2026-12-21', 'other', 'Banana'), ...f }).success).toBe(true);
  });
  it('every entry shows in exactly one meal, also after its own meal was removed', () => {
    const rows = [...logs, log('7', '2026-12-21', 'other', 'Banana', { mealId: 'm1', mealName: 'Pre-workout' }), log('8', '2026-12-21', 'other', 'Tea', { mealId: 'gone', mealName: 'Old' })];
    const shown = sections.flatMap((s) => entriesOf(rows, s, custom).map((r) => r.id));
    expect([...shown].sort()).toEqual(rows.map((r) => r.id).sort());
    expect(entriesOf(rows, { slot: 'other' }, custom).map((r) => r.id)).toEqual(['8']);
    expect(entriesOf(rows, { slot: 'other' }, []).map((r) => r.id)).toEqual(['7', '8']);
  });
});
