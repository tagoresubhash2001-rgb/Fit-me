# FitMe root cause analysis

21 December 2026. Base `19999a1` (2.12.11). Branch `feature/master-audit-repair`, not pushed. Each row: what the person saw, why, what changed, how it was
checked, and what is left. No new packages were added for any fix.

## R1. Common Indian foods could not be found
- **Problem:** "sorakaya curry" answered Prawn curry; "beerakaya" answered Pear; "kandipappu", "బీరకాయ" and "लौकी की सब्जी" found nothing.
- **Root causes:** (a) the dishes were missing; (b) the search allowed one missing word, even the food word itself; (c) spelling tolerance was applied to words the catalogue already knew; (d) words in Indian scripts were compared letter by letter with no link to the Latin spelling; (e) names typed without a space were not joined.
- **Files:** `functions/src/foods/search.ts`, `regional.ts`, `vernacular.ts`, `dishKit.ts`, `catalog.ts`, `dishes.ts`.
- **Change:** 76 dishes; exact-name index; script-to-Latin conversion for five scripts; the food word can never be the missing one.
- **Tests:** `functions/test/foodSearch.test.ts`; e2e `food-log.cjs`; 25 searches before and after in `FITME_FOOD_DATABASE_REPORT.md`.
- **Left:** recipes are "pending review" by a nutritionist. Needs the seed and a functions deploy to go live.
- **Commit:** `1051a6f`

## R2. 4,944 USDA foods showed 0 g of carbohydrate
- **Problem:** foods such as bread, pizza, paella and rice dishes from the USDA survey set had calories but no carbs.
- **Root cause:** USDA lists nutrient 205 (carbohydrate) and 205.2 (another method). The import rounded 205.2 to 205, and the second line replaced the first, so the real value was thrown away. The seed also never corrected foods already stored.
- **Files:** `functions/src/foods/catalog.ts`, `scripts/build-foods.ts`, `scripts/seed-foods.ts`.
- **Change:** only whole nutrient numbers are matched; the build stops if calories do not follow from the macros in more than 10 % of a dataset; the seed repairs only that known wrong value and leaves foods an admin edited.
- **Tests:** `functions/test/usdaImport.test.ts` (3); seed run on the emulator: 4,944 repaired on the first run, 0 on the second.
- **Left:** the live catalogue was built by the same code, so it very likely has the fault, but the live data was not read. It needs the seed. Diary entries people already saved keep their 0 g; past logs were not changed.
- **Commit:** `0c0db41`

## R3. Typed amounts were changed
- **Problem:** 1.3 became 1.5; 125 g became 130 g; typing "1." lost the dot; changing the unit changed the amount of food.
- **Root cause:** the typed value was rounded to the step of the − and + buttons, and each unit change rounded again. A cup or spoon had one weight for every food.
- **Files:** `src/domain/quantity.ts`, `src/components/ui/Stepper.tsx`, `src/features/food/QuantityEditor.tsx`, `FoodScreen.tsx`.
- **Change:** typing keeps its decimals; exact grams are kept behind a unit change; household units use the food's own density; custom portion. An old entry keeps the unit weight it was saved with.
- **Tests:** `quantity.test.ts`, `controls.test.tsx`, e2e "a decimal amount and a unit change are kept exactly".
- **Left:** density for foods without their own cup weight is an average and is marked approximate.
- **Commit:** `6f3622d`

## R4. No way to reuse past food
- **Problem:** every meal had to be searched again.
- **Root cause:** the diary data was there but no screen used it, and copying had no safe all-or-nothing write.
- **Change, files, tests:** `FITME_FOOD_HISTORY_IMPLEMENTATION.md`. **Commit:** `287d5d4`

## R5. Watch data was missing or old on Android
- **Problem:** heart rate variability, blood oxygen, breathing rate and total energy never arrived. The "latest" heart rate was an old one. Awake time was counted as sleep.
- **Root causes:** the app asked Health Connect for daily averages of types it does not average, and the refusal was swallowed; "newest 1 reading" returns the oldest record on Android; sleep stages were not read; day limits used the phone's zone, not the person's.
- **Files:** `src/data/healthSync.ts`, `src/domain/healthSync.ts`, `src/domain/dates.ts`.
- **Tests:** `healthSync.test.ts`, `timezone.test.ts`, and the live and new code against the same Health Connect records on an Android 16 emulator (`FITME_HEALTH_CONNECT_AUDIT.md`).
- **Left:** no real watch tested. **Commit:** `e7fa668`

## R6. Connecting Health Connect could time out
- **Problem:** the first connection shows an introduction and a long permission list. FitMe gave up after 45 seconds and reported a failure while the person was still reading.
- **Root cause:** a limit made for silent calls was used for a screen a person answers. Found on the emulator.
- **Change:** 5 minutes. **Files:** `src/data/healthSync.ts`. **Tests:** connection completed on the emulator. **Commit:** `d0abbe7`

## R7. iPhone step counter was never registered
- **Problem:** steps from the iPhone's own counter could not work.
- **Root cause:** the scene started the standard screen class, not FitMe's, so the step plugin was never added.
- **Files:** `ios/App/App/SceneDelegate.swift`. **Tests:** none possible: this Mac has no full Xcode. BLOCKED. **Commit:** `e7fa668`

## R8. A wrong food could be saved from a photo
- **Problem:** the first catalogue match was taken as right.
- **Root cause:** only one match was returned by the server and shown.
- **Files:** `functions/src/ai/foodPhoto.ts`, `ScanFood.tsx`, `FoodReview.tsx`.
- **Change:** up to 5 choices; an unclear food blocks saving until the person chooses. Older apps still get the old field.
- **Tests:** `scan.test.ts`, `newFeatures.test.ts`, `qc-scan.cjs` 3/3. **Left:** a real AI answer was not tested (no key used). **Commit:** `f1f006a`

## R9. Tab names were cut off; heart data was hidden in Steps
- **Root cause:** tabs shrank below their text; heart cards had no place of their own.
- **Change:** tabs scroll sideways; new Heart tab; Heart, watch list and data labels in Telugu, Tamil and Hindi.
- **Tests:** e2e `food-log`, `health`, `a11y-keyboard`; 360 px Telugu check without sideways scrolling. **Commits:** `1506c95`, `a6c7701`, `003bce9`
