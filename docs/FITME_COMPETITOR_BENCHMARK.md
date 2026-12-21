# FitMe competitor benchmark

December 2026. How to read the matrix:

- **Y** yes, **P** partly or paid, **N** no, checked in a source for this report.
- **y / n** generally known about the product, not checked again.
- **?** not checked. An unknown is left open, not guessed.
- Accuracy, accessibility, speed and offline use were **not tested** on other apps, so most of those cells are open.

HM HealthifyMe, MFP MyFitnessPal, CR Cronometer, FB Fitbit (now Google Health), SH Samsung Health, AH Apple Health, HC Health Connect, GC Garmin
Connect, WH WHOOP, OU Oura, ZP Zepp, MI Mi Fitness. FitMe = this branch.

| Capability | HM | MFP | CR | FB | SH | AH | HC | GC | WH | OU | ZP | MI | FitMe |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Food search | y | y | y | y | y | n | n | P | n | n | Y | n | Y |
| Regional (Indian) foods | Y | ? | ? | ? | ? | n | n | ? | n | n | ? | n | Y |
| Nutrition detail | ? | ? | Y | ? | ? | n | n | ? | n | n | ? | n | Y |
| Food diary | y | y | y | y | y | n | n | P | n | n | Y | n | Y |
| Food history, recent | y | y | y | y | ? | n | n | ? | n | n | ? | n | Y |
| Saved meals | ? | y | y | y | ? | n | n | ? | n | n | ? | n | Y |
| Quantity editing | y | y | y | y | y | n | n | ? | n | n | ? | n | Y |
| Recipes | ? | y | y | ? | ? | n | n | ? | n | n | ? | n | Y |
| Barcode | ? | P | Y | ? | ? | n | n | ? | n | n | ? | n | Y |
| Photo food | Y | P | P | ? | ? | n | n | P | n | ? | Y | n | P |
| Voice food | Y | P | ? | ? | ? | n | n | ? | n | n | ? | n | P |
| Workouts | y | y | y | y | y | y | Y | y | y | y | y | y | Y |
| Heart rate | P | P | P | y | Y | y | Y | Y | Y | y | Y | y | P |
| Resting heart rate | ? | ? | ? | y | ? | y | Y | y | y | y | ? | ? | P |
| HRV | ? | ? | ? | y | ? | y | Y | y | Y | y | ? | ? | P |
| Sleep | y | ? | ? | y | Y | y | Y | Y | Y | y | Y | y | P |
| Activity, steps | y | y | y | y | Y | y | Y | Y | y | y | Y | y | Y |
| Device sync | y | y | y | y | Y | y | Y | Y | Y | Y | Y | Y | P |
| Health permissions control | ? | ? | ? | ? | y | y | Y | ? | ? | ? | ? | ? | Y |
| Progress charts | y | y | y | y | y | y | n | y | y | y | y | y | Y |
| Coaching | Y | ? | n | ? | ? | n | n | y | y | y | ? | n | P |
| Notifications | y | y | ? | y | y | y | n | y | y | y | y | y | Y |
| Data export | ? | ? | y | y | y | y | ? | y | Y | y | ? | ? | Y |
| Accessibility | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | Y |
| Performance | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | Y |
| Offline | ? | ? | ? | ? | ? | ? | y | ? | ? | ? | ? | ? | Y |

FitMe "P": photo and coach need the server AI and were not tested with real AI here; voice was tested with typed sentences only; watch data was
tested on an emulator only. FitMe accessibility: automatic check without violations. Speed: `FITME_PERFORMANCE_REPORT.md`.

## Facts checked

- HealthifyMe: photo logging, voice assistant, says it has 10,000+ Indian foods.
- MyFitnessPal: barcode, photo and voice logging are in Premium.
- Cronometer: photo logging is in Gold; barcode is free; 84 nutrients.
- Garmin: nutrition needs Connect+ (about 7 US dollars a month).
- Zepp: food log with photo is free.
- Google Fit (legacy): no new developers since May 2024; ends after 2026. FitMe does not use it, so nothing to migrate.

## Gaps and decisions

| Gap | Decision | Reason |
|---|---|---|
| Regional dishes and native-script search | Implemented now | Core need of the first market; public data |
| Recent, frequent, favourites, copy | Implemented now | Uses data people already have; free |
| Exact amounts and units | Improved | Wrong numbers damage trust |
| Voice food logging | Implemented now | Uses the phone's own speech recogniser; no server cost |
| Photo with several choices | Improved | Safer than one guess |
| Heart screen, HRV, sleep stages, blood pressure | Improved | The data was there but not read |
| Brinjal poriyal and more regional dishes | Later | Needs recipe review by a nutritionist |
| Direct vendor clouds | Later | Approval and yearly cost for Google; keys needed |
| Live heart rate, own watch app | Later | Needs a Wear OS app and hardware |
| Recovery or readiness score | Excluded for now | No validated method; risk of a misleading health claim |
| Google Fit | Excluded | Ends |

## Sources

HealthifyMe: TechCrunch articles. MyFitnessPal: support.myfitnesspal.com/hc/en-us/articles/360032625951. Cronometer: cronometer.com/gold and
cronometer.com/blog/photo-logging. Garmin: garmin.com nutrition blog. Zepp: us.amazfit.com/pages/food-log. Others: `FITME_WEARABLE_COMPATIBILITY.md`.
