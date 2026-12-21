# FitMe performance report (Phase 10)

## Master repair, 21 December 2026 (branch `feature/master-audit-repair`)

Live code 2.12.11 and this branch, measured on the same Mac with the same emulators: Pixel 7 size, processor slowed 4 times, development build. Two
runs each. The food test had 600 diary entries over 60 days.

| Measure | Live code | This branch | Change |
|---|---|---|---|
| Open Health, first time | 835, 844 ms | 853, 841 ms | same |
| Open Workouts, first time | 838, 830 ms | 838, 845 ms | same |
| Open Planner, first time | 837, 839 ms | 880, 846 ms | same within noise |
| Back to Home | 179, 181 ms | 191, 217 ms | 10 to 36 ms slower |
| Home scrolling | 59.4 frames a second, 0 dropped | same | same |
| Open the food diary | 142, 131 ms | 123, 128 ms | same |
| Open "Add food" | 97, 89 ms | 158, 149 ms | **about 60 ms slower**: it now loads recent, frequent and favourite foods. Still well under a quarter of a second |
| One key in the search box | 12, 11 ms | 16, 16 ms | 4 ms slower |
| Typing to first result | 317, 316 ms | 317, 313 ms | same |
| Server search, average of 25 searches | 0.41 ms | 0.26 ms | faster |

There was no general slowness to repair in these numbers, and none is claimed. Not measured: a real phone, battery, memory, the live network. Lighthouse
was not run again. The rest of this page is from 2.12.0.

---

6 December 2026. Measured, not estimated. Lighthouse 12 in headless Chrome, simulated mid-range phone on a slow 4G
network ("mobile") and a desktop profile. Raw JSON results were kept outside the repository (scratch folder).

## Summary in simple words

- The website is fast: 98 to 100 out of 100.
- The app's first screen on a slow phone network scores 84 (desktop 99). The slowest part is the time until the
  welcome text appears (about 4.5 s on the slow test phone, about 1 s on desktop).
- Accessibility is 100 for the app and 99 for the website.
- The app's search score (66) is on purpose: the app pages tell search engines not to list them. The website is 100.

## Lighthouse on https://fit-me1.web.app

| Page | Profile | Performance | Accessibility | Best practices | SEO | First text (FCP) | Largest text or image (LCP) | Blocking time | Layout shift |
|---|---|---|---|---|---|---|---|---|---|
| Website `/` (before, 2.10.1) | mobile | 98 | 99 | 100 | 100 | - | 2.0 s | 49 ms | 0.018 |
| Website `/` (before, 2.10.1) | desktop | 100 | 99 | 100 | 100 | - | 0.5 s | 0 ms | 0.001 |
| App `/app/` (before, 2.10.1) | mobile | 84 | 100 | 96 | 66 (noindex on purpose) | 1.8 s | 4.5 s | 9 ms | 0 |
| App `/app/` (before, 2.10.1) | desktop | 99 | 100 | 96 | 66 (noindex on purpose) | - | 1.0 s | 0 ms | 0 |

### Where the 4.5 s comes from (app, mobile)

- The largest element is the welcome sentence ("No password needed...").
- Before it can show, the app loads React (65 KB), the app code (60 KB) and the Firebase database and sign-in code
  (about 200 KB, compressed), then checks for a saved sign-in, then loads the welcome screen.
- The fonts for the language list (Hindi, Telugu, Tamil, Arabic: about 146 KB) load on the welcome screen because
  the list shows each language in its own script.
- Local repeated runs of the same build vary between 2.0 s and 5.5 s for the same page (the test tool's simulation
  is sensitive to request order), so a single run is not trustworthy.
- **Tried and not kept:** starting the welcome-screen download in parallel with the sign-in check. Measured with 3
  to 4 runs before and after: no difference, because the browser already requests it about 0.1 s after the sign-in
  code. A change without a measured gain was removed again.
- Next candidates (not done; each needs measuring): load the language-list fonts only when the list is opened;
  show the welcome text before Firebase finishes loading.

## Bundle size (production build 2.11.0)

| Item | Size (compressed) | Loaded |
|---|---|---|
| Whole web build | 13 MB on disk (240 script files, images, fonts, website pages) | - |
| First app screen (scripts) | about 370 KB transferred | at start |
| Firebase database code | 105 KB | at start (needed for data and offline) |
| React | 73 KB | at start |
| Firebase core and sign-in | 49 KB + 38 KB | at start |
| PDF reports (jsPDF, html2canvas) | 124 KB + 46 KB | only when a PDF is made |
| Map for GPS walks (Leaflet) | 42 KB | only on the GPS walk screen |
| Recipe list for meal plans | 18 KB | only in the meal planner |
| Admin panel | separate chunks | only for staff on `/admin` |

**Code splitting:** every screen is its own file (71 lazy-loaded parts). A signed-out visitor downloads only the
welcome screen; heavy parts (PDF, maps, admin, meal plan data) load only when used.

## Images and fonts

- Website app screenshots: AVIF and WebP at 1x and 2x (688 KB for all of them), with `srcset`, so phones get the
  small size.
- Fonts: Inter plus Noto Sans for Telugu, Devanagari, Tamil, Kannada, Malayalam and Arabic, split per script and
  weight (35 files); a page loads only the scripts it shows.
- PNG screenshots in `public/screenshots/` (2.7 MB): two are used by the install prompt (PWA manifest); the numbered
  `phone-1` to `phone-10` are store-listing images. Normal pages do not load them.

## Caching and updates

| File type | Cache rule | Why |
|---|---|---|
| Hashed scripts, styles, fonts (`/assets/*`) | 1 year, immutable | The name changes with every build |
| `index.html`, app shell | no-cache | Users get a new version at once |
| Service worker `sw.js` | no-cache, no-store | Updates are noticed immediately |
| Icons, images | 1 day | |

The service worker precaches the app shell, so the app opens offline.

## Firestore reads and writes

- The app reads with the offline cache on (persistent cache, multi-tab). Screens listen to small queries per day or
  per period, not whole collections.
- Export (2.10.1): the 30 record types are read at the same time instead of one after another. Live export went
  from about 100 s to a few seconds; delete uses batches of 400 writes.
- Indexes: all composite indexes are listed in `firestore.indexes.json` and deployed; the deployed list matches
  (`FITME_FIREBASE_STATUS.md`).

## Offline and retry

- Writes made offline are kept by Firestore and sent when the network comes back (`sync.cjs` checks two sessions
  of one account: 0.9 s and 3.2 s to appear on the other device).
- The AI and other server calls show a clear "try again" message on failure (`qc-scan.cjs`); nothing is saved
  until the user confirms.

## Not measured (and why)

| Item | Status |
|---|---|
| Cloud Functions cold start and latency | BLOCKED: functions cannot deploy while billing is off |
| Memory and battery on a phone | AWAITING HARDWARE VERIFICATION (needs a real phone with Android Studio profiler) |
| GPS walk battery use with the screen locked | AWAITING HARDWARE VERIFICATION |

## After (2.12.0, live, 6 December 2026)

| Page | Profile | Performance | Accessibility | Best practices | SEO | FCP | LCP | Blocking time | Layout shift |
|---|---|---|---|---|---|---|---|---|---|
| Website `/` | mobile | 98 | 99 | 100 | 100 | 1.7 s | 2.0 s | 11 ms | 0.018 |
| Website `/` | desktop | 100 | 99 | 100 | 100 | 0.4 s | 0.5 s | 0 ms | 0.001 |
| App `/app/` (3 runs) | mobile | 83, 84, 83 | 100 | 96 | 66 (noindex on purpose) | 1.8 s | 4.4 to 4.5 s | 0 to 28 ms | 0 |
| App `/app/` | desktop | 99 | 100 | 96 | 66 (noindex on purpose) | 0.5 s | 0.9 s | 0 ms | 0 |

**Before vs after:** the same within normal run-to-run noise. Phases 9 and 10 added features and tests but no speed
changes, and nothing got slower. The app's slow-phone first screen (about 4.5 s) is the main open speed item; the
next candidates are listed above.
