# FitMe nutrition system, food scanner and personal plans (Phase 7, version 2.9.0)

This page explains where food values come from, how the scanner works, and how meal and fitness plans are made.
FitMe gives general guidance. It is not a clinical dietitian and not a doctor.

## A. Food database

| Part | What it holds | Source of values | Code |
|---|---|---|---|
| IFCT 2017 foods | 514 raw Indian foods | Indian Food Composition Tables 2017 (NIN Hyderabad) | `functions/src/foods/catalog.ts` `ifctFoods` |
| USDA foods | About 12,400 foods (SR Legacy, FNDDS, Foundation) | USDA FoodData Central | `functions/src/foods/usda.ts` |
| FitMe standard recipes | 294 dishes: South Indian, Andhra and Telangana, Kerala, North Indian, Punjabi, Gujarati, street food, sweets, drinks, and global dishes | Calculated from each recipe's raw ingredients (IFCT 2017 first, USDA when IFCT has no value). This is the same recipe method that food tables use. | `functions/src/foods/dishes.ts`, `ingredients.ts` |
| Older curated dishes | 54 dishes | FitMe estimates | `functions/src/foods/curated.ts` |
| Packaged foods | About 3,000 products plus barcode lookup | Open Food Facts | `functions/src/foods/barcode.ts` |

Every food stores:

- its `source` and `dataset`
- `reviewStatus`: recipes start as `pending_review` until a nutrition reviewer approves them in Admin

**Household measures.** Every recipe has a serving in a household unit: katori (150 g), piece, plate, bowl, cup,
glass, slice or roll. Each unit has its gram weight and names in Telugu, Hindi and Tamil. The quantity editor
(`src/domain/quantity.ts`) also offers grams and generic units.

**Search in many languages.** Every recipe has English names, regional spellings (aliases) and native-script
names. Search folds spellings (for example "idly" and "idli") and is tolerant of typing mistakes.

**New in 2.9.0: tags from ingredients** (`functions/src/foods/planTags.ts`, unit tested). Tags come from each
recipe's ingredient list, never from guessing at the name:

- **Diet:** vegan, vegetarian, eggetarian, pescatarian or non-vegetarian.
- **Allergens:**
  - peanuts, tree nuts, dairy, lactose
  - eggs, gluten, soy, fish, shellfish, sesame, mustard
  - corn, coconut, banana, tomato, chickpea, lentils, oats, rice
  - chocolate, caffeine, garlic, onion, citrus
- **Budget-friendly:** none of the costlier ingredients, such as meat, fish, paneer, cheese, nuts, dried fruit or olive oil. This is a simple rule, not shop prices.
- **Jain:** vegetarian or vegan, with no onion, garlic, root vegetables or honey.
- **Meal type:** breakfast, lunch, dinner or snack. Role: base, side, full plate, snack or drink.

The tags are written to `foods/dish-*` the next time the food catalogue is seeded. Seeding only adds fields: it
never changes the values that are already there.

**Not done yet:**

- A nutritionist has not reviewed the recipe values or gram weights.
- Restaurant-style portions are not included.
- More regional dishes per state need adding.

These are listed in `FITME_GAP_ANALYSIS.md`.

## B. Food scanner (camera and gallery)

The steps, as built:

1. **Camera or gallery.**
   - On the phone it uses the native camera or photo picker.
   - On the web it uses the webcam or a file picker.
   - It asks for camera permission in context.
2. **Prepare.** The photo is resized to 1280 px and compressed on the device. Bad files are refused with a clear message.
3. **Analyse.**
   - The `analyzeFoodPhoto` Cloud Function calls Gemini with the key held in Secret Manager. The key never reaches the app.
   - Premium is checked on the server.
   - There is a daily limit, and a 70-second timeout.
4. **Identify and estimate.**
   - Each item comes back with a name, a portion, and a **range** of grams and nutrients, plus a confidence level.
   - Items are matched to the food database when possible.
5. **Confirm.**
   - The user reviews every item, changes the grams, or removes items. Low-confidence items show "please check before adding".
   - Nothing is saved until the user taps Add.
6. **Save.** The confirmed items go to the food diary with their source.

**Photo storage.** The photo is sent straight to the function and is **not stored** in Firebase Storage. This is
on purpose: it is less personal data to keep, in line with the data minimisation idea in the DPDP Act. The
master prompt step "upload to Storage" is replaced by this safer flow.

**Errors handled:**

- no camera, or permission off
- wrong file type, or file too big
- not food
- Premium locked
- daily limit reached
- offline
- timeout
- other failure

Image quality warnings: dark, blurry, too far, or part of the plate cut off.

**Barcode.** FitMe's own database is checked first, then Open Food Facts. There is a daily limit of 200 lookups per
account.

**Status: BLOCKED (live).** Cloud Functions cannot run on fit-me1 until billing is turned on, so live scan and
barcode lookups fail with the "could not be analysed" message. The flow was checked with the Functions emulator
(`e2e/features-21.cjs`, barcode step).

## C. Meal plans (rules-based, no AI)

Screen: Planner → "Create a plan" → Meals (`/planner/create`). Logic: `src/domain/mealPlan.ts` (unit tested).

**Inputs:**

- from the profile: calorie and protein targets, diet, allergies, dietary restrictions, country
- chosen on the screen: cuisines, ingredients at home, budget-friendly, "I track my blood sugar", 1 or 7 days

**Hard rules (a dish that breaks one is never shown):**

- The diet always holds. A restriction can make it stricter: for example, a "vegan" restriction on a
  non-vegetarian profile gives a vegan plan.
- An allergy rules a dish out if it matches the dish's ingredient tags **or** its names (all languages).
- Jain, halal, kosher, no beef and no pork are applied by ingredient.
- With "I track my blood sugar" there are no drinks, more fibre, and large fried snacks are moved down the list.
  The calorie target is not changed.

**How a day is built:**

1. Calories are split: breakfast 25 %, lunch 35 %, snack 10 %, dinner 30 %.
2. Lunch and dinner are either one full plate (for example biryani or bisi bele bath) or a base with a side (roti or
   rice with a dal or curry).
3. Preferred dishes score higher. A dish scores higher for:
   - protein and fibre per calorie
   - the chosen cuisines
   - the user's country
   - budget dishes, when chosen
   - ingredients at home
4. The same dish is not repeated within about 2–3 days.
5. If the day is short of protein, one protein-rich side (dal, curry, paneer, egg or meat, as the diet allows) is
   added.
6. Portions are adjusted one step at a time (one piece, or half a bowl) until the day is within about 8–10 % of the
   calorie target.

**Editing.** Each dish has "−", "+" and "Swap". Swap picks another dish of the same role. After editing, the user can:

- save the plan (`users/{uid}/mealPlans`, owner-only)
- log any meal to the food diary
- add the whole plan to the planner

**Disclaimer** on the screen: "not a replacement for a clinical dietitian".

**Data the plans use.** `src/data/planFoods.json` holds 266 recipes, with sweets, chutneys and pickles left out. It is
built by `functions/src/scripts/build-plan-foods.ts` from the food catalogue and loads only on the plan screen.

## D. Personal fitness plan engine (rules-based, with safety filters)

Screen: Planner → "Create a plan" → Fitness, or Workouts → "Fitness plan". Logic: `src/domain/fitnessPlan.ts`
(unit tested).

**Inputs:**

- **Profile:** age, level (beginner, intermediate or advanced) and equipment.
- **Chosen on the screen:**
  - the goal: lose weight, gain weight, build muscle, general fitness, endurance, flexibility, healthy lifestyle, or diabetes lifestyle tracking
  - 1 or 4 weeks
  - the days the user can train
  - minutes per session
  - health limits
  - instructions from a doctor or physiotherapist

**Safety first.** The safety rules run before anything is shown.

- **Health limits.** These are the same answers as the yoga safety check (`settings/yogaSafety`), kept in one place.
  The table shows which limit leaves out which activity.

  | Limit | Left out |
  |---|---|
  | pregnancy | running, intervals |
  | heart condition | running, intervals |
  | knee | running, intervals |
  | recent surgery | everything except walking and gentle yoga |
  | hernia | strength, intervals |
  | balance | running, cycling |
  | high blood pressure, back, eyes | intervals |
  | epilepsy | cycling |

- **Effort:**
  - With pregnancy, a heart condition, recent surgery or high blood pressure, all effort is kept "easy".
  - Beginners and adults aged 65 or over never get interval sessions.
- **Yoga:** only sessions the yoga module recommends for that level and those limits.
- **Instructions from a doctor or physiotherapist:**
  - They are shown first, word for word.
  - The plan never overrides them, and FitMe does not try to read them.
  - The user is told their doctor's instructions come first.
- **What is removed:** anything left out is listed ("Left out for your safety: …").

**How the plan is built:**

- Each goal has a weekly pattern of sessions.
- The number of training days depends on the level (3, 4 or 5, plus one for the muscle and endurance goals).
- For the lose weight, healthy lifestyle and diabetes goals, a daily walk is added on the other days.
- The plan never has more than two days in a row with no activity.
- For diabetes lifestyle tracking, it adds a 10-minute walk after a meal every day and 2–3 strength days, with a note to
  check blood sugar only if the doctor asked. There is no medicine or insulin advice.
- 4-week plans build up (week 2 ×1.15, week 3 ×1.3) and then ease off (week 4 ×0.85).
- Each session links to a real timer preset or yoga session, so "Start" opens it.
- Food targets (calories and protein) come from the profile.

**Editing.** Each session has "−5 min", "+5 min" and "Remove". The user can then save the plan (`users/{uid}/fitnessPlans`) or add it to the
planner.

**Who can use it.** Both planners are rules-based and not AI, so they are open to every plan. "Add to planner" shows
only when the planner is open for the user's plan. AI meal plans and the AI workout generator stay Pro, through the
server-checked `aiGenerate` function.

## Tests

| Kind | File | What it checks |
|---|---|---|
| Unit | `src/domain/__tests__/plans-engine.test.ts` | Recipe data; same plan for the same seed; calories within 20 % on average (8–10 % per day after fitting); diet never broken; allergens never included; jain and restriction narrowing; diabetes (no drinks, more fibre); cuisine and budget preference; serving rounding; swap and servings edits; fitness safety filters (knee, heart, recent surgery, pregnancy yoga); age 65+ and beginner rules; 4-week progression; diabetes walks and clinician note first |
| Unit (functions) | `functions/test/planTags.test.ts` | Diet class, allergens, budget, jain, main ingredients, role per dish |
| Rules | `tests/rules/firestore.rules.test.ts` ("meal and fitness plans") | Owner-only; at most 7 meal days and 28 fitness days; goal list; clinician note up to 500 characters |
| Browser | `e2e/plans.cjs` (in CI) | 7-day vegetarian plan with disclaimer; edit servings and swap; saved plan returns after reload; log a meal to the diary; knee limit removes running and intervals for 4 weeks; clinician note first; after-meal walks; Start opens the timer |
