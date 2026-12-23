import { describe, expect, it } from 'vitest';
import { computeDish, dishFoods, finalizeCatalog, ifctFoods, legacyCuratedFoods, parseIfct, type IngredientTable, type CatalogFood } from '../src/foods/catalog';
import { DISHES } from '../src/foods/dishes';
import { INGREDIENTS } from '../src/foods/ingredients';
import { editDistance, fold, FoodIndex, romanize } from '../src/foods/search';
import { REGIONAL_DISHES } from '../src/foods/regional';
import { VERNACULAR, VERNACULAR_BY_ID } from '../src/foods/vernacular';
import { mergeNames, tokensFor } from '../src/scripts/seed-foods';

// Every ingredient at 100 kcal / 100 g (rice-like macros) so recipe arithmetic is easy to check.
const table = Object.fromEntries(Object.keys(INGREDIENTS).map((k) => [k, { calories: 100, proteinG: 2, carbsG: 20, fatG: 1, fiberG: 1, sodiumMg: 10 }])) as unknown as IngredientTable;

const generic = (id: string, name: string, extra: Partial<CatalogFood> = {}): CatalogFood => ({
  id,
  name,
  aliases: [],
  category: 'Other',
  countries: [],
  source: 'usda',
  dataset: 'USDA FoodData Central, SR Legacy',
  sourceId: id,
  per100g: { calories: 100, proteinG: 1, carbsG: 1, fatG: 1, fiberG: 1 },
  micros: {},
  servings: [],
  rank: 50,
  reviewStatus: 'approved',
  license: 'CC0',
  ...extra,
});

const catalog = [
  ...legacyCuratedFoods(),
  ...dishFoods(table),
  generic('usda-1', 'Pasta, cooked, enriched, without added salt'),
  generic('usda-2', 'Apples, raw, with skin'),
  generic('usda-3', 'Chicken, broilers or fryers, breast, meat only, cooked, roasted'),
  generic('usda-4', 'Cereals, oats, regular and quick, not fortified, dry'),
  generic('usda-5', 'Cucumber, with peel, raw'),
  generic('ifct-D043', 'Cucumber, green, elongate', { source: 'ifct', countries: ['IN'], keywords: ['Dosakaya', 'Kheera'], rank: 60 }),
];
const index = new FoodIndex(catalog);
const names = (q: string, country = 'IN') => index.search(q, { country, limit: 10 }).items.map((f) => f.name);

describe('folding and distance', () => {
  it('meets transliteration variants', () => {
    expect(fold('idly')).toBe(fold('idli'));
    expect(fold('iddli')).toBe(fold('idli'));
    expect(fold('dosai')).toBe(fold('dosa'));
    expect(fold('dose')).toBe(fold('dosa'));
    expect(fold('wada')).toBe(fold('vada'));
    expect(fold('zeera')).toBe(fold('jeera'));
    expect(fold('apples')).toBe(fold('apple'));
  });
  it('edit distance with transpositions and early exit', () => {
    expect(editDistance('spagheti', 'spaghetti', 2)).toBe(1);
    expect(editDistance('chikcen', 'chicken', 2)).toBe(1);
    expect(editDistance('masla', 'masala', 1)).toBe(1);
    expect(editDistance('pizza', 'pasta', 1)).toBe(2);
  });
});

describe('food search (owner list, PRD 0.1)', () => {
  it('dosa returns every dosa variant, not three or four', () => {
    const r = index.search('dosa', { country: 'IN', limit: 100 });
    const all = r.items.map((f) => f.name);
    for (const n of ['Plain dosa', 'Masala dosa', 'Onion dosa', 'Rava dosa', 'Set dosa', 'Ghee roast dosa', 'Mysore masala dosa', 'Paper dosa', 'Ragi dosa', 'Pesarattu (green gram dosa)', 'Egg dosa', 'Upma pesarattu'])
      expect(all, n).toContain(n);
    expect(r.total).toBeGreaterThanOrEqual(25);
    expect(all[0]).toBe('Plain dosa');
    // The Telugu name of cucumber (dosakaya) must not push it above real dosas.
    expect(all.slice(0, 20)).not.toContain('Cucumber, green, elongate');
  });
  it.each([
    ['onion dosa', 'Onion dosa'],
    ['upma dosa', 'Upma pesarattu'],
    ['rava dosa', 'Rava dosa'],
    ['idli', 'Idli'],
    ['idly', 'Idli'],
    ['iddli', 'Idli'],
    ['vada', 'Medu vada'],
    ['pongal', 'Ven pongal'],
    ['penne alfredo', 'Penne alfredo'],
    ['pizza', 'Margherita pizza'],
    ['masla dosa', 'Masala dosa'],
    ['chiken biryani', 'Chicken dum biryani'],
    ['curd rice', 'Curd rice'],
  ])('%s -> %s first', (q, first) => {
    expect(names(q)[0]).toBe(first);
  });
  it.each([
    ['biryani', ['Chicken dum biryani', 'Mutton biryani', 'Vegetable biryani', 'Hyderabadi chicken biryani']],
    ['pasta', ['Pasta with tomato sauce', 'Penne alfredo', 'Penne arrabbiata', 'Pasta, cooked, enriched, without added salt']],
    ['oats', ['Oatmeal with milk', 'Cereals, oats, regular and quick, not fortified, dry']],
    ['apple', ['Apples, raw, with skin']],
    ['chicken breast', ['Chicken, broilers or fryers, breast, meat only, cooked, roasted']],
    ['spagheti', ['Spaghetti bolognese', 'Spaghetti carbonara']],
  ])('%s finds %j', (q, expected) => {
    const r = index.search(q, { country: 'IN', limit: 100 }).items.map((f) => f.name);
    for (const e of expected) expect(r).toContain(e);
  });
  it('pages instead of cutting results off', () => {
    const first = index.search('dosa', { limit: 5 });
    const second = index.search('dosa', { limit: 5, offset: 5 });
    expect(first.items).toHaveLength(5);
    expect(second.items).toHaveLength(5);
    expect(second.items[0].id).not.toBe(first.items[0].id);
    expect(first.total).toBe(second.total);
  });
  it('is case and accent insensitive', () => {
    expect(names('PÃO DE QUEIJO')[0]).toBe('Pão de queijo');
    expect(names('Onion DOSA')[0]).toBe('Onion dosa');
  });
  it('local names in native script are searchable', () => {
    expect(names('ఉల్లి దోశ')[0]).toBe('Onion dosa');
    expect(names('इडली')[0]).toBe('Idli');
  });
  it('the user country ranks first', () => {
    expect(index.search('cucumber', { country: 'IN' }).items[0].name).toBe('Cucumber, green, elongate');
    expect(index.search('cucumber', { country: 'US' }).items[0].name).toBe('Cucumber, with peel, raw');
  });
  it('empty or stop-word queries return nothing', () => {
    expect(index.search('  ').total).toBe(0);
    expect(index.search('with and').total).toBe(0);
  });
});

describe('catalogue building', () => {
  it('computes a dish from its recipe and cooked weight', () => {
    const dish = DISHES.find((d) => d.id === 'si-onion-dosa')!;
    const grams = Object.values(dish.recipe).reduce((a, b) => a + b, 0);
    const { perServing, per100 } = computeDish(dish, table);
    expect(perServing.calories).toBeCloseTo(grams, 6); // 100 kcal per 100 g of each ingredient
    expect(per100.calories).toBeCloseTo((grams * 100) / dish.grams, 6);
    expect(perServing.sodiumMg).toBeCloseTo(grams / 10, 6);
  });
  it('every dish has unique ids, aliases and positive weights', () => {
    const ids = new Set(DISHES.map((d) => d.id));
    expect(ids.size).toBe(DISHES.length);
    for (const d of DISHES) {
      expect(d.grams, d.id).toBeGreaterThan(0);
      expect(Object.keys(d.recipe).length, d.id).toBeGreaterThan(0);
    }
    expect(DISHES.length).toBeGreaterThanOrEqual(250);
  });
  it('converts IFCT units (g per 100 g, kJ) and keeps regional names as keywords', () => {
    const csv = [
      '"Food Code; code","Food Name; name","Local Name; lang","Food Group; grup","Energy; enerc","Total Fat; fatce","Dietary Fiber; fibtg","Carbohydrate; choavldf","Protein; protcnt","Sodium (Na); na","Calcium (Ca); ca","Vitamin A; vita"',
      '"L002","Milk, whole, Cow","H. Doodh; Tel. Palu.","Milk and Milk Products","305","4.48","0","4.94","3.26","0.02546","0.118","0.00001367"',
      '"T013","Ghee","H. Ghee","Edible Oils and Fats","0","100","0","0","0","0","0","0"',
      '"D010","Brinjal-1","","Other Vegetables","113","0.3","4","2","1","0","0","0"',
    ].join('\n');
    const rows = parseIfct(csv);
    expect(rows[0].per100).toMatchObject({ calories: 73, fatG: 4.5, sodiumMg: 25.46, calciumMg: 118, vitaminAUg: 13.67 });
    expect(rows[1].per100.calories).toBe(900);
    const foods = ifctFoods(rows);
    expect(foods.map((f) => f.id)).toEqual(['ifct-L002', 'ifct-T013']); // numbered cultivars skipped
    expect(foods[0].keywords).toEqual(['Doodh', 'Palu']);
  });
  it('offline tokens include folded prefixes and aliases', () => {
    const t = tokensFor({ name: 'Idli', aliases: ['idly'], names: { te: 'ఇడ్లీ' } });
    expect(t).toEqual(expect.arrayContaining(['id', 'idl', 'idli', 'idly']));
  });
});

/** Regional search on the real recipe catalogue (ingredient values are a test table; names and ranking are real). */
const regional = new FoodIndex(finalizeForTest());
function finalizeForTest() {
  const vernacular = Object.entries(VERNACULAR).map(([code, x]) => generic(`ifct-${code}`, x.aliases[0], { source: 'ifct', countries: ['IN'], aliases: x.aliases, names: x.names as Record<string, string>, rank: 60 }));
  const staples = Object.entries(VERNACULAR_BY_ID).map(([id, x]) => generic(id, x.aliases[0]));
  return finalizeCatalog([...legacyCuratedFoods(), ...dishFoods(table), ...vernacular, ...staples]).filter((f) => f.canonicalId === f.id);
}
const first = (q: string, language = 'en') => regional.search(q, { country: 'IN', language, limit: 10 });

describe('regional catalogue and search (owner list)', () => {
  it.each([
    ['palakura pappu', 'Palakura pappu'], ['పాలకూర పప్పు', 'Palakura pappu'], ['கீரை பருப்பு', 'Palakura pappu'], ['palakoora pappu', 'Palakura pappu'],
    ['tomato pappu', 'Tomato pappu'], ['gongura pappu', 'Gongura pappu'], ['dosakaya pappu', 'Dosakaya pappu'], ['dosakayapappu', 'Dosakaya pappu'], ['mamidikaya pappu', 'Mamidikaya pappu'], ['mudda pappu', 'Mudda pappu'],
    ['kandipappu', 'Toor dal (tadka)'], ['kandi pappu', 'Toor dal (tadka)'], ['pesara pappu', 'Moong dal'], ['pappu charu', 'Pappu charu'],
    ['tomato curry', 'Tomato curry'], ['vankaya kura', 'Vankaya kura'], ['వంకాయ కూర', 'Vankaya kura'], ['aloo curry', 'Aloo curry'], ['aloo fry', 'Potato fry'], ['bangaladumpa fry', 'Potato fry'], ['tomato potato curry', 'Tomato potato curry'],
    ['munakkaya tomato curry', 'Munakkaya tomato curry'], ['bendakaya fry', 'Okra fry (bendakaya vepudu)'], ['dondakaya fry', 'Ivy gourd fry (dondakaya vepudu)'], ['beans fry', 'Beans fry'], ['cabbage curry', 'Cabbage curry'],
    ['sorakaya curry', 'Sorakaya curry'], ['beerakaya curry', 'Beerakaya curry'], ['బీరకాయ కూర', 'Beerakaya curry'], ['dosakaya curry', 'Dosakaya curry'],
    ['tomato pachadi', 'Tomato pachadi'], ['gongura pachadi', 'Gongura pachadi'], ['dosakaya pachadi', 'Dosakaya pachadi'], ['vankaya pachadi', 'Vankaya pachadi'], ['allam pachadi', 'Allam pachadi'], ['kobbari pachadi', 'Coconut chutney'],
    ['pesarattu', 'Pesarattu (green gram dosa)'], ['pulihora', 'Tamarind rice (pulihora)'], ['ragi sangati', 'Ragi sangati / mudde'], ['ragi mudde', 'Ragi sangati / mudde'], ['jonna roti', 'Jowar roti'], ['curd rice', 'Curd rice'],
    ['sambar', 'Sambar'], ['సాంబార్', 'Sambar'], ['சாம்பார்', 'Sambar'], ['rasam', 'Rasam'], ['saaru', 'Rasam'],
    ['keerai kootu', 'Keerai kootu'], ['kootu', 'Kootu'], ['tomato thokku', 'Tomato thokku'], ['pongal', 'Ven pongal'], ['lemon rice', 'Lemon rice'],
    ['bisi bele bath', 'Bisi bele bath'], ['akki roti', 'Akki roti'], ['kosambari', 'Kosambari'], ['avial', 'Avial'], ['olan', 'Olan'], ['erissery', 'Erissery'], ['puttu', 'Puttu'], ['appam', 'Appam'], ['thoran', 'Thoran'],
    ['dal tadka', 'Dal tadka'], ['dal makhani', 'Dal makhani'], ['rajma', 'Rajma (kidney bean curry)'], ['chole', 'Chole (chickpea curry)'], ['aloo gobi', 'Aloo gobi'], ['bhindi masala', 'Bhindi masala'], ['palak paneer', 'Palak paneer'], ['vegetable pulao', 'Vegetable pulao'],
    ['tomoto pappu', 'Tomato pappu'], ['అన్నం', 'White rice (cooked)'], ['rice', 'White rice (cooked)'],
  ])('%s -> %s first, and is not flagged as a partial match', (q, name) => {
    const r = first(q);
    expect(r.items[0]?.name).toBe(name);
    expect(r.partial).toBe(false);
  });

  it.each([
    ['పాలు', 'milk'], ['milk', 'milk'], ['perugu', 'curd'], ['పెరుగు', 'curd'], ['banana', 'banana'], ['முருங்கைக்காய்', 'drumstick'], ['kakarakaya', 'bitter gourd'],
  ])('staple %s resolves to the plain food, not a dish made with it', (q, alias) => {
    expect(first(q).items[0].aliases).toContain(alias);
  });

  it.each([
    ['pappu', 5],
    ['tomato', 5],
    ['poriyal', 5],
    ['palya', 5],
    ['kuzhambu', 2],
    ['keerai', 3],
  ])('generic query %s offers choices instead of one dish', (q, atLeast) => {
    const got = first(q).items.map((f) => f.name);
    expect(new Set(got).size).toBeGreaterThanOrEqual(atLeast);
  });

  it('never answers a named vegetable with an unrelated dish', () => {
    for (const q of ['sorakaya curry', 'beerakaya curry', 'dosakaya pappu', 'akki roti']) {
      const got = first(q).items.map((f) => f.name);
      for (const wrong of ['Prawn curry', 'Mudda pappu', 'Pear', 'Ragi roti']) expect(got, q).not.toContain(wrong);
    }
  });

  it('one record per dish: no name leads to two canonical records with the same name', () => {
    const catalog = finalizeForTest();
    const seen = new Map<string, string>();
    for (const f of catalog.filter((x) => x.source === 'curated')) {
      const k = f.name.toLowerCase();
      expect(seen.get(k), k).toBeUndefined();
      seen.set(k, f.id);
    }
    expect(catalog.map((f) => f.id)).not.toContain('cur-in-rice');
    expect(catalog.find((f) => f.id === 'dish-gl-rice-cooked')!.aliases).toContain('rice');
  });

  it('native names use one script only and every regional dish has a Telugu or Tamil name', () => {
    const script: Record<string, RegExp> = { te: /^[ఀ-౿‌\s(),/-]+$/, ta: /^[஀-௿\s(),/-]+$/, hi: /^[ऀ-ॿ\s(),/-]+$/ };
    for (const f of [...REGIONAL_DISHES, ...Object.values(VERNACULAR).map((x) => ({ id: x.aliases[0], names: x.names }))])
      for (const [lang, n] of Object.entries(f.names ?? {})) expect(n, `${f.id} ${lang}`).toMatch(script[lang]);
    for (const x of REGIONAL_DISHES) expect(Boolean(x.names?.te || x.names?.ta), x.id).toBe(true);
  });

  it('romanises Indian scripts the way people type them', () => {
    expect(fold(romanize('బీరకాయ'))).toBe(fold('beerakaya'));
    expect(fold(romanize('సాంబార్'))).toBe(fold('sambar'));
    expect(fold(romanize('வெண்டைக்காய்'))).toBe(fold('vendaikkaay'));
    expect(romanize('dosa')).toBe('dosa');
    // Malayalam: chillu letters and voicing after a nasal.
    expect(fold(romanize('സാമ്പാർ'))).toBe(fold('sambar'));
    expect(romanize('ചോറ്')).toBe('chor');
    expect(fold(romanize('അവിയൽ'))).toBe(fold('aviyal'));
  });

  it('every record says how its values were obtained', () => {
    const f = finalizeForTest();
    expect(f.find((x) => x.id === 'dish-at-tomato-curry')).toMatchObject({ confidence: 'medium', state: 'cooked', reviewStatus: 'pending_review', canonicalId: 'dish-at-tomato-curry' });
    expect(f.find((x) => x.id === 'dish-at-tomato-curry')!.ingredients).toHaveProperty('tomato');
    expect(f.find((x) => x.id === 'cur-in-sambar')!.confidence).toBe('low');
    expect(f.find((x) => x.id === 'ifct-L002')!.confidence).toBe('high');
  });

  it('recipe weights are plausible for the served portion', () => {
    // Water is added or lost while cooking; a ratio outside this range would mean a typing mistake.
    for (const x of REGIONAL_DISHES) {
      const solids = Object.values(x.recipe).reduce((a, b) => a + b, 0);
      expect(solids / x.grams, x.id).toBeLessThan(2.4);
      expect(solids / x.grams, x.id).toBeGreaterThan(0.25);
    }
  });

  it('the seed adds missing languages, keeps edited names and fixes only known wrong ones', () => {
    expect(mergeNames('dish-x', { te: 'edited' }, { te: 'built', ta: 'new' })).toEqual({ te: 'edited', ta: 'new' });
    expect(mergeNames('dish-ni-baingan-bharta', { te: 'వంకాయ పచ్చడి' }, {}).te).toBe('బైంగన్ భర్తా');
    expect(mergeNames('dish-ni-baingan-bharta', { te: 'admin' }, {}).te).toBe('admin');
  });
});
