# FitMe performance audit (product review)

23 December 2026. Measured, same Mac, same emulators, live code 2.13.0 (`df8f041`) against this branch, three runs each, alternating. Tool: `e2e/perf.cjs` (Chrome, Pixel 7 size, processor slowed 4 times, development server).

## Screen changes and scrolling

| Measure | 2.13.0 (3 runs) | This branch (3 runs) | Verdict |
|---|---|---|---|
| Home scrolling | 60, 60, 60 frames a second, 0 dropped, 0 long tasks | 59.4, 59.4, 59.4, 0 dropped, 0 long tasks | Same |
| Open Health, first time | 873, 836, 827 ms | 846, 838, 862 ms | Same |
| Open Workouts, first time | 826, 831, 825 ms | 833, 835, 832 ms | Same |
| Open Planner, first time | 841, 835, 842 ms | 837, 841, 836 ms | Same |
| Back to Home | 180, 222, 215 ms | 212, 198, 229 ms | Same within noise |
| Health again | 159, 152, 150 ms | 154, 157, 177 ms | Same within noise |

Home now also draws the second ring and the Points tile and listens to the points balance; no measurable cost.

## Size of the built app

| Item | 2.13.0 | This branch | Note |
|---|---|---|---|
| First script of the app (compressed) | 74.4 KB | 76.0 KB | +1.6 KB: language screen, bell, points sync |
| All scripts (compressed) | 1,400 KB in 245 files | 1,492 KB in 245 files | +92 KB, almost all translations |
| Telugu texts (loaded only when Telugu is chosen) | 27.7 KB | 39.8 KB | |
| Kannada texts (only when Kannada is chosen) | 7.4 KB | 30.1 KB | |

A person downloads English plus the one language they chose, so a Telugu user downloads about 12 KB more than before.

## Database reads and writes added

| Where | Cost | Kept small by |
|---|---|---|
| Points | 2 listeners (balance document; newest 40 ledger entries) | Limits; one collection |
| Points claim | 1 function call after a diary entry and on app open | Delayed and merged (4 s), never two at once, skipped offline, 60 a day at most on the server; the server reads 8 days of 5 record types |
| Notification list | 1 listener (newest 50), existed before | - |
| Your data card | 21 count requests when Settings is opened | Counts are aggregated on the server (not document reads per record); skipped offline |
| Reminder history | 1 small write per reminder shown | Fixed id, create only |

## Not measured

| Item | Why |
|---|---|
| Real phones (high, mid, low end), battery, memory | No hardware. The Android 16 emulator run proves function, not speed |
| Production build timings and Lighthouse | Not rerun; the size table above is from production builds of both versions |
| Live network and Cloud Functions cold start for `points.claim` | Nothing is deployed |

## Findings

- No speed fault was found that needed a fix in this round; none is claimed as improved.
- The button robot showed that the development server loads a screen in 3 to 5 s; that is the development server, not the product.
