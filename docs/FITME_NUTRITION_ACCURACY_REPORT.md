# FitMe nutrition accuracy report

21 December 2026.

## What was checked

| Check | Result |
|---|---|
| Calories compared with 4 x protein + 4 x carbs + 9 x fat for all 13,372 foods | Found the carbohydrate fault. More than 25 % apart: 3,906 foods before, 309 after |
| The 309 that remain | Looked at a sample of 15: alcohol (its energy is not in the macros), spices and leaves with a lot of fibre, sour juices and vinegar, and one USDA entry ("Sweet potato fries, school") that does not add up in the source |
| The 76 new dishes | 0 more than 25 % apart |
| Foods whose calories changed | 0 |
| Amount x unit x nutrition | Unit tests: grams, spoons, cups, katori, pieces, custom portion, unit switching, limits |
| What is shown is what is saved | Same function gives both (`quantityResult`) |

## How a dish is calculated

Raw ingredients for one serving, values from IFCT 2017 or USDA, divided by the cooked weight. Example per 100 g:

| Dish | kcal | Protein | Carbs | Fat | Fibre | One serving |
|---|---|---|---|---|---|---|
| Tomato curry | 68 | 1.3 g | 5.4 g | 4.5 g | 2.4 g | 150 g |
| Dosakaya pappu | 96 | 4.9 g | 12.6 g | 2.6 g | 3.1 g | 150 g |
| Sorakaya curry | 52 | 0.9 g | 3.4 g | 3.7 g | 2.7 g | 150 g |

The gram amounts are FitMe's own standard-recipe assumptions. A home recipe with more oil has more calories.

## Household measures

A cup of oil, cooked rice and puffed rice no longer weigh the same. The food's own cup or spoon weight is used when it exists. Otherwise the
median weight of that kind of food in USDA data is used and marked approximate. Foods eaten by the piece (idli, roti) do not offer cups.

## Limits

- **Diary entries saved earlier with 0 g carbs stay as they are.** Adding such a food again from Recent or Favourites copies its old values. Search it again to get the right ones. Repairing past entries would change users' records and needs the owner's decision.
- Carbohydrate matters for people with diabetes, so the seed that carries this repair should go first.
- A nutritionist has not reviewed the recipes. They are stored as `pending_review`.
- Calories per entry are rounded to whole numbers.
- Uncooked grains and pulses are marked, because weighing them cooked would overstate the calories.
