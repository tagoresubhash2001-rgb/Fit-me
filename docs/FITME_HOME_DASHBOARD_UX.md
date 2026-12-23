# FitMe Home dashboard

23 December 2026. Status: INTEGRATION VERIFIED in Chrome (phone size). Screenshots: `docs/screenshots/engage/`.

## What a new person saw first (2.13.0, 412 px phone)

Greeting, then "Verify your email", then "Free plan", then "Nothing logged today yet". The calorie card, which is the
reason to open the app, started below the first screen.

## Changes

| Change | Why | Why not otherwise |
|---|---|---|
| On phones the calorie card comes directly after the greeting; account notices follow it | The primary job (see today, log food) must be visible without scrolling | Removing the notices was rejected: verifying an email protects the account. Wider screens keep the notices on top because there is room |
| Dual calorie ring: food outside, activity inside | One glance shows eating and moving against their own goals | Adding burned calories to "remaining" was rejected: the calorie target already includes the activity level, so it would count activity twice |
| The inner ring has a goal only when the person's own targets exist | A goal must never be invented | With general targets only the food ring is drawn |
| Inner goal depends on the source | A watch reports all energy above rest, so the goal is daily use minus resting use. Without a watch only logged workouts are counted, so the goal is the part above a sedentary day | One whole-day goal for both would leave the ring almost empty for people without a watch, every day |
| Coloured dots next to "Eaten" and "Burned", plus a sentence naming the inner ring | The link between rows and rings must not rely on colour alone | |
| New tile "FitMe Points" | See `FITME_POINTS_AND_REWARDS.md` | |

Screen-reader labels: "Food: 0 of 2,164 kcal eaten" and "Activity: 0 of 600 kcal burned".

## Order on a phone now

Greeting · owner banners (if any) · general-targets prompt (if the profile is incomplete) · Calories with rings and
macros · account notices · Water, Steps, Workout, Sleep, Heart, Stress, Weight, Points, Streaks · Today's schedule ·
Weight trend · Coach.

## Disagreement recorded

- Growth view: keep "Verify your email" at the very top, because verified accounts return more often.
- Usability view: a first-time user must see what the app does before being asked for anything.
- Decision: usability wins on phones; the notice is one card lower, not removed.

## Open

- The tile grid now holds nine tiles, so the last row has one empty place on phones. Cosmetic (P3).
- "Upgrade" and "Free plan" are still shown. Whether everything is free is a live setting ("Free Launch") that this
  work did not change; see `FITME_PRODUCT_DECISION_REGISTER.md`.
