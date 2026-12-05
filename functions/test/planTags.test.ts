import { describe, expect, it } from 'vitest';
import { DISHES } from '../src/foods/dishes';
import { allergensOf, dietClass, isBudget, isJain, mainIngredients, planRole } from '../src/foods/planTags';

const dish = (id: string) => DISHES.find((d) => d.id === id)!;

describe('meal planner tags come from the recipe ingredients', () => {
  it('diet class', () => {
    expect(dietClass({ atta: 30, salt: 0.5 })).toBe('vegan');
    expect(dietClass({ atta: 30, ghee: 5 })).toBe('vegetarian');
    expect(dietClass({ egg: 50, oil: 5 })).toBe('eggetarian');
    expect(dietClass({ fish: 100, rice: 50 })).toBe('pescatarian');
    expect(dietClass({ chicken: 100, curd: 20 })).toBe('non_vegetarian');
  });
  it('allergens, budget, jain and main ingredients', () => {
    expect(allergensOf({ peanuts: 10, atta: 30 })).toEqual(expect.arrayContaining(['peanuts', 'gluten']));
    expect(allergensOf({ ghee: 5 })).toContain('dairy');
    expect(allergensOf({ ghee: 5 })).not.toContain('lactose');
    expect(isBudget({ toorDal: 30, rice: 50 })).toBe(true);
    expect(isBudget({ paneer: 80 })).toBe(false);
    expect(isJain({ toorDal: 30, tomato: 20 })).toBe(true);
    expect(isJain({ toorDal: 30, onion: 20 })).toBe(false);
    expect(mainIngredients({ rice: 50, salt: 1, toorDal: 30, oil: 5 })).toEqual(['rice', 'toorDal']);
  });
  it('every dish gets a role; sweets and pickles are left out of plans', () => {
    for (const d of DISHES) {
      const r = planRole(d.category, d.id);
      if (d.category === 'Sweets' || d.category === 'Chutneys and pickles') expect(r).toBeNull();
      else expect(r).not.toBeNull();
    }
    expect(planRole(dish('ni-phulka').category, 'ni-phulka')).toBe('base');
  });
});
