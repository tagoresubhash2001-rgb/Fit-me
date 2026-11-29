# FitMe 2.1 progress

Kept up to date after every section, so a new session can continue from here. Task brief: owner messages of 29 Nov 2026 ("FitMe 2.1: Resume, Cashfree-Ready Website, ...").
Last pushed release: 2.0.2 (`ebba0ca`).

| Section | Status | Done | Left |
|---|---|---|---|
| 0 Resume | Done | Work from the stopped session reviewed and committed as "WIP 2.1" | |
| 1 Audit | Done | `docs/AUDIT-LAUNCH.md` (After 2.1 column is "Pending" until each fix is tested); needs P/Q/R rows | Add website payments and update-notification rows |
| P Cashfree-ready website | Done (needs live check after deploy) | Business details admin setting with warning (`appConfig/app.business`, default email sinfoxmedia@gmail.com because sindulis.com has no mail server); Contact Us business block; Terms and Conditions, Refunds and Cancellations Policy, Privacy (Cashfree) rewritten; /pricing from live config with comparison table and tax; navbar + footer links; prerendered full legal text, prices and business details (no JavaScript needed); sitemap | Live check, other website languages (website is English only) |
| Q Website-only purchases | Mostly done | Checkout dialog on /pricing (sign-in via /app?next=, summary, coupon, Cashfree, return verification); server: INR order from price list, coupon, prepaid periods that stack, one idempotent fulfilment for return page + webhook (order events), plan-active inbox + push; admin Finance > Website checkout (Test/Live, Live disabled until live keys); Integrations key names fixed (was CASHFREE_CLIENT_ID) + live key slots + create-if-missing; app Plans screen without prices, Upgrade opens website with one-time link (createWebLink/redeemWebLink) in Chrome Custom Tab; account panel in browser (history, receipts, cancel); auto unlock toast; Refresh my plan; no-prices scan test; rules tests | Sandbox payment run (needs test keys in Secret Manager), emulator unlock test, integration tests |
| R Update notifications | Mostly done | Web prompt on website + web app: Update now / Later (1 hour, new visit asks again), unsaved-text warning, checks on open, tab return and every 30 min; APK updater checks on start, resume and every 6 h; release announcement once per version (topics per platform + language, direct to 2.0.x tokens, inbox for all) from Admin > Releases "Notify users" and from the release workflow (`--notify`); app version reported on push registration and counted in Admin > Releases | Live test with open tabs and the 2.0.2 APK |
| A Sign-in | Not started | | Debug key fingerprint, account linking, tests |
| B Logging | Partial | Planner item model (`ScheduleItem` in `src/domain/models.ts`), rules test | Planner add/edit/skip/repeat/reschedule UI, barcode |
| C Reminders | Mostly done | Domain logic + 15 tests (`src/domain/reminders.ts`); device scheduling, web while open (`src/data/reminders.ts`); Settings card (`src/features/settings/ReminderSettings.tsx`); native buttons Add water / Snooze / Done without opening the app (`android/.../notify/`); channels in 10 languages; server push names a channel (`functions/src/lib/push.ts`); web push via FCM (`src/data/push.ts`, `src/sw.ts`); tier default free (policy, PRD, CLAUDE.md, Plans) | Notification primer at the right moment, emulator tests, other languages |
| D Live notification | Mostly done | Native ongoing notification with system timer and Pause / Resume / Stop (`LiveNotification.java`), replaces the GPS service notification; shared live store (`src/data/notify.ts`); Nova Bar pill with pause/resume; daily steps + calories option | Emulator test |
| E Progress photos | Done (needs device test) | Data layer, rules + tests, export links, FLAG_SECURE; screen in Health > Weight (`src/features/health/ProgressPhotos.tsx`): add front/side/back from camera or gallery, timeline with date and weight, compare before/after, blur until tapped (default on, synced), delete with undo | Emulator and browser test |
| F PDF reports | Done (web proved; phone share needs device test) | `src/domain/report.ts` (+ tests), canvas renderer in every script + jsPDF (`src/features/reports/reportPdf.ts`), Health > Progress card with week/month/year, preview, download, share (Capacitor Share on phones); `e2e/features-21.cjs` downloads a real PDF | Emulator share test |
| G Voice | Not started | | |
| H Performance | Not started | | |
| I Rest of PRD | Not started | | AI hub + generators, planner, languages, accessibility |
| Test plan / results | Not started | | |
| Release 2.1.0 | Not started | | |

Checks at the last commit: app lint clean, 208 unit tests, 61 rules tests, functions lint clean + 82 tests, web build with prerender OK.
