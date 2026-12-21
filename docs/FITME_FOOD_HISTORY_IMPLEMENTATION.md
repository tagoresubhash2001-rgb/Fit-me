# FitMe food history

21 December 2026. Commit `287d5d4`. Status: INTEGRATION VERIFIED (emulator, Chrome). Not live.

| Feature | How it works | Files |
|---|---|---|
| Recent and frequent foods | Computed from the person's own diary. No copy is stored | `src/domain/foodHistory.ts`, `HistoryPanel.tsx` |
| Favourites | One small record per food | `users/{uid}/favoriteFoods`, `src/data/foodHistory.ts` |
| Copy a meal or a day | New entries on the chosen day; the old day is not touched | `FoodScreen.tsx` |
| Past meals | Whole earlier meals, added with one tap | `HistoryPanel.tsx` |
| Own meal names | Kept as `customMeals`; entries carry `mealId` and `mealName` and still belong to a standard meal | `src/domain/models.ts` |
| Saved meals can be edited | Amounts and names | `AddFoodSheet.tsx` |

**All or nothing:** a copy of several foods is one write, so half a meal is never saved. Undo removes all of it.

**Old data:** entries without the new fields work as before. No migration is needed.

**Security:** `favoriteFoods` uses the same owner-only rule as the diary. It is in the account export and in account deletion. The **rules must be
deployed before the app**, or saving a favourite is refused.

**Tests:** `foodHistory.test.ts`; rules tests; e2e "recent food is offered and favourites are kept" and "copy yesterday's lunch adds new entries and
leaves yesterday as it was".

**Limits:** a copied entry keeps the nutrition it was first saved with. History looks at recent diary days, not at all years.
