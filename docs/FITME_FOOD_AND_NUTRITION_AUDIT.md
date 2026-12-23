# FitMe food and nutrition audit

23 December 2026. The catalogue, search, quantities and history were rebuilt in release 2.13.0 (see `FITME_FOOD_DATABASE_REPORT.md`, `FITME_NUTRITION_ACCURACY_REPORT.md`, `FITME_FOOD_HISTORY_IMPLEMENTATION.md`). This review re-checked the brief's examples and found one new fault.

## The brief's examples (run on this branch)

Checked with the 424 curated dishes and FitMe recipes only (the USDA and IFCT rows need a download and were not loaded for this check). Country India.

| Typed | First five answers | Matches found |
|---|---|---|
| pappu | Toor dal (tadka); Pappu charu; Mudda pappu; Tomato pappu; Dosakaya pappu | 29 |
| Tomato Pappu | Tomato pappu; Tomato curry; Tomato pachadi; Tomato rice; Tomato soup | 14 |
| Palakura Pappu | Palakura pappu; Munagaku pappu; Thotakura pappu; Menthikura pappu; Gongura pappu | 5 |
| Tomato Pachadi | Tomato pachadi; Tomato thokku; Tomato chutney | 3 |
| Aloo Curry | Aloo curry; Aloo gobi; Aloo methi; Aloo palak; Aloo matar | 8 |
| Aloo Fry | Potato fry; Aloo curry; Aloo poha; Aloo gobi; Aloo methi | 25 |
| Tomato Potato Curry | Tomato potato curry | 1 |
| Munakkaya Tomato | Munakkaya tomato curry; Tomato curry; Tomato pappu; Tomato pachadi; Tomato rice | 16 |
| పప్పు (Telugu) | Toor dal (tadka); Pappu charu; Mudda pappu; Tomato pappu; Dosakaya pappu | 29 |
| பருப்பு (Tamil) | Mudda pappu; Toor dal (tadka); Beans paruppu usili; Pappu charu; Moong dal | 29 |
| दाल (Hindi) | Toor dal (tadka); Dal tadka; Dal khichdi; Dal makhani; Moong dal | 29 |
| ಸಾಂಬಾರ್ (Kannada) | Sambar; Sambar idli; Sambar vada; Drumstick sambar; Pongal with sambar and chutney | 9 |
| ಅನ್ನ (Kannada) | Steamed white rice; Coconut rice; Vangi bath; Rasam rice; Tomato rice | 12 |
| idly, dosai, upma, curd rice, palak panir (spelling variants) | Idli; Plain dosa; Rava upma; Curd rice; Palak paneer | - |

"Pappu" does **not** pick Palakura pappu: it offers 29 dals, the plain ones first. Nothing is added to the diary until the person chooses one and confirms the amount.

## Fault found and fixed: Malayalam script

| | Before | After |
|---|---|---|
| സാമ്പാർ (sambar) | nothing found | Sambar; Sambar idli; Sambar vada; Drumstick sambar; ... |
| ചോറ് (cooked rice) | Ghee rice; Steamed white rice; Hakka noodles; ... | White rice (cooked); Ghee rice; Steamed white rice |

- Root cause: Malayalam writes some final consonants as single "chillu" signs (ർ, ൽ, ൻ ...), which the script-to-Latin step did not know, and says p, t, k as b, d, g after a nasal sound, as Tamil does. "ചോറ്" (choru) was also missing as a name for cooked rice.
- Change: `functions/src/foods/search.ts` (`romanize`), `functions/src/foods/dishes.ts` (rice answers to choru, chor, anna, bhaat).
- Tests: 3 new checks in `functions/test/foodSearch.test.ts`; all 123 food search tests pass.
- Reaches users only with a functions deploy (search) and the food seed (names).

## Quantities and nutrition (re-checked by the existing tests, no change)

| Requirement | Evidence |
|---|---|
| Grams, millilitres, pieces, cups, spoons, katori, own portion | `src/domain/__tests__/quantity.test.ts` |
| Decimal amounts kept as typed | same; e2e `food-log` "a decimal amount and a unit change are kept exactly" |
| Cooked and raw marked | `isUncooked` and the note on the food sheet |
| Calories, protein, carbs, fat, fibre from the same function for screen and database | `quantityResult` |
| Recipes computed from ingredients | `functions/test/foods.test.ts` |

## Still open (unchanged from 2.13.0)

| Item | Severity |
|---|---|
| **The live food list has not been updated**: up to 4,944 USDA foods show 0 g carbohydrate, and the 76 regional dishes and the Malayalam names are missing, until the seed is run on production. It needs the owner's GitHub "workflow" permission step | P1 for people who count carbohydrate |
| Diary entries saved earlier with 0 g carbohydrate stay as they are | P2 |
| Recipes are FitMe's standard recipes, not reviewed by a nutritionist (`pending_review`) | P2 |
| Kannada and Malayalam native dish names exist for few dishes; search works through the romanised form | P3 |
| Real speech and the real photo AI were not tested | BLOCKED (device, key) |
