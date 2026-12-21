# FitMe UI and UX audit

21 December 2026. The approved design was kept. Checked in Chrome and, for devices and Heart, on an Android 16 emulator.

| Area | Found | Result |
|---|---|---|
| Food search | Wrong and missing answers | Fixed |
| Food detail and amount | Typed decimals lost, units changed the amount | Fixed |
| Food logging | Everything searched again each time | Recent, frequent, favourites, past meals, copy |
| Photo review | First guess accepted | Choices; unclear food blocks saving and is titled with the word heard, not a guess |
| Voice | Did not exist | New, same review screen |
| Tabs | Names cut off ("Sav...") | Tabs scroll sideways |
| Health dashboard | Heart data hidden in Steps | New Heart tab; Home heart and stress cards open it |
| Connected devices | List looked like proof of support | "Data received" only after real records; help steps |
| Connecting Health Connect | Failure message while still reading | 5-minute limit |
| Workouts | Watch workouts had no distance or heart rate | Added, labelled Device-derived |
| Languages | Heart, watch list and labels in English for Telugu, Tamil and Hindi | Translated; needs a native reader |
| Dashboard, water, sleep, profile, settings, sign-in, notifications, plans | No new fault found by the browser run-throughs | Not changed |

## Checks

- Automatic accessibility check (axe): no violations on iPhone, iPad and desktop sizes, light and dark. Keyboard-only run: PASS.
- No sideways scrolling at 360, 768, 1024, 1280 and 1920 px, and at 360 px in Telugu on Food, Heart and Settings.
- Older browser run-throughs: see `FITME_TEST_RESULTS.md`.

## Known, not changed

- About 940 texts in each of Telugu, Tamil and Hindi are still English (mostly less used screens).
- Standard buttons are 36 px high; 40 px or more is better for touch. This is a design decision for the owner.
- "Workouts" in Telugu wraps to two lines in the bottom bar on a 360 px phone.
- The unit list cuts long unit names on small phones ("1 cup (8 fl"); the full name shows when opened.
- Back button and screen-keyboard behaviour were not tested on a real phone.
