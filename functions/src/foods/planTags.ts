import type { Dish } from './dishes';
import type { Ingredient } from './ingredients';

/**
 * Tags for the meal planner, derived ONLY from each standard recipe's ingredient list (no guessing from names).
 * Used by scripts/build-plan-foods.ts to write src/data/planFoods.json.
 */
export type DietClass = 'vegan' | 'vegetarian' | 'eggetarian' | 'pescatarian' | 'non_vegetarian';

const MEAT: Ingredient[] = ['chicken', 'chickenThigh', 'mutton', 'beefMince', 'pork'];
const SEAFOOD: Ingredient[] = ['fish', 'salmon', 'tuna', 'prawns'];
const DAIRY: Ingredient[] = ['milk', 'buffaloMilk', 'paneer', 'khoa', 'curd', 'cream', 'butter', 'cheese', 'mozzarella', 'parmesan', 'ghee'];
const GLUTEN: Ingredient[] = ['atta', 'maida', 'rava', 'vermicelli', 'bread', 'wholeBread', 'bun', 'pastaDry', 'eggNoodlesDry', 'tortilla', 'soySauce', 'oats'];
const TREE_NUTS: Ingredient[] = ['cashew', 'almond'];
/** Costlier ingredients: a dish without any of these is tagged "budget". A simple, documented heuristic, not prices. */
const COSTLY: Ingredient[] = [...MEAT, ...SEAFOOD, 'paneer', 'khoa', 'cream', 'cheese', 'mozzarella', 'parmesan', 'cashew', 'almond', 'raisins', 'dates', 'avocado', 'apricotDried', 'oliveOil', 'mushroom', 'quinoa', 'butter'];
/** Jain: no meat, fish, egg, honey, or root vegetables / onion / garlic. */
const JAIN_EXCLUDED: Ingredient[] = ['onion', 'garlic', 'potato', 'carrot', 'beetroot', 'ginger', 'sweetPotato', 'colocasia', 'tapioca', 'yam', 'cassava', 'honey'];

const ALLERGEN_INGREDIENTS: Record<string, Ingredient[]> = {
  peanuts: ['peanuts', 'peanutButter'],
  tree_nuts: TREE_NUTS,
  dairy: DAIRY,
  lactose: DAIRY.filter((i) => i !== 'ghee'),
  eggs: ['egg', 'eggNoodlesDry', 'mayonnaise'],
  gluten: GLUTEN,
  soy: ['soyaBean', 'tofu', 'soySauce'],
  fish: ['fish', 'salmon', 'tuna'],
  shellfish: ['prawns'],
  sesame: ['sesame'],
  mustard: ['mustardSeeds', 'mustardGreens'],
  corn: ['maize', 'sweetCorn', 'cornTortilla'],
  coconut: ['coconut', 'dryCoconut', 'coconutMilk'],
  banana: ['banana', 'rawBanana'],
  tomato: ['tomato', 'tomatoPuree'],
  chickpea: ['chickpeas', 'besan', 'chanaDal', 'blackChana'],
  lentils: ['chanaDal', 'uradDal', 'moongDal', 'moong', 'masoorDal', 'toorDal', 'horseGram', 'cowpea'],
  oats: ['oats'],
  rice: ['rice', 'parboiledRice', 'brownRice', 'poha', 'puffedRice', 'riceNoodles'],
  chocolate: ['cocoa'],
  caffeine: ['coffee', 'tea', 'cocoa'],
  garlic: ['garlic'],
  onion: ['onion'],
  citrus: ['lemon'],
};

export function dietClass(recipe: Dish['recipe']): DietClass {
  const has = (list: Ingredient[]) => list.some((i) => (recipe[i] ?? 0) > 0);
  if (has(MEAT)) return 'non_vegetarian';
  if (has(SEAFOOD)) return 'pescatarian';
  if ((recipe.egg ?? 0) > 0 || (recipe.eggNoodlesDry ?? 0) > 0 || (recipe.mayonnaise ?? 0) > 0) return 'eggetarian';
  if (has(DAIRY) || (recipe.honey ?? 0) > 0) return 'vegetarian';
  return 'vegan';
}

export function allergensOf(recipe: Dish['recipe']): string[] {
  return Object.entries(ALLERGEN_INGREDIENTS)
    .filter(([, list]) => list.some((i) => (recipe[i] ?? 0) > 0))
    .map(([a]) => a);
}

export function isBudget(recipe: Dish['recipe']): boolean {
  return !COSTLY.some((i) => (recipe[i] ?? 0) > 0);
}

export function isJain(recipe: Dish['recipe']): boolean {
  return dietClass(recipe) === 'vegetarian' || dietClass(recipe) === 'vegan' ? !JAIN_EXCLUDED.some((i) => (recipe[i] ?? 0) > 0) : false;
}

/** Ingredients that make up the dish (salt, oil, spices and water left out), for "use what I have". */
const MINOR: Ingredient[] = ['salt', 'oil', 'ghee', 'turmeric', 'cumin', 'mustardSeeds', 'fenugreekSeeds', 'pepper', 'redChilli', 'greenChilli', 'curryLeaves', 'coriander', 'ginger', 'garlic', 'sugar', 'lemon', 'mint'];
export function mainIngredients(recipe: Dish['recipe']): string[] {
  return (Object.entries(recipe) as Array<[Ingredient, number]>)
    .filter(([i, g]) => g > 0 && !MINOR.includes(i))
    .sort((a, b) => b[1] - a[1])
    .map(([i]) => i);
}

/**
 * Role of a dish in a meal. "base" = roti / rice to eat with a "side" (curry, dal); "full" = a complete plate
 * (biryani, dosa with chutney counted separately is still "full"); "snack"; "drink". Sweets, chutneys and
 * pickles are left out of generated plans.
 */
export type PlanRole = 'base' | 'side' | 'full' | 'snack' | 'drink';
export type PlanSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';

export function planRole(category: string, id: string): PlanRole | null {
  if (category === 'Sweets' || category === 'Chutneys and pickles') return null;
  if (category === 'Breads') return id.includes('garlic-bread') ? 'snack' : 'base';
  if (/^(in-brown-rice|gl-rice-cooked)$/.test(id)) return 'base';
  if (category === 'Curries' || category === 'Dals') return 'side';
  if (category === 'Beverages') return 'drink';
  if (['Snacks', 'Street food', 'Starters'].includes(category)) return 'snack';
  return 'full';
}

export function planSlots(category: string, role: PlanRole): PlanSlot[] {
  if (role === 'snack' || role === 'drink') return ['snack'];
  if (category === 'Breakfast' || category === 'Eggs') return ['breakfast'];
  if (role === 'base' || role === 'side') return ['lunch', 'dinner'];
  return ['lunch', 'dinner'];
}
