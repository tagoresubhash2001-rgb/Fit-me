# FitMe 2.1 progress

Kept up to date after every section, so a new session can continue from here. Task brief: owner messages of 29 Nov 2026 ("FitMe 2.1: Resume, Cashfree-Ready Website, ...").
Last pushed release: 2.0.2 (`ebba0ca`).

| Section | Status | Done | Left |
|---|---|---|---|
| 0 Resume | Done | Work from the stopped session reviewed and committed as "WIP 2.1" | |
| 1 Audit | Done | `docs/AUDIT-LAUNCH.md` (After 2.1 column is "Pending" until each fix is tested); needs P/Q/R rows | Add website payments and update-notification rows |
| P Cashfree-ready website | Not started | | Contact business details (admin setting), Terms and Conditions, Refunds and Cancellations, /pricing, privacy payments text, footer, sitemap, prerender |
| Q Website-only purchases | Not started | | Checkout on /pricing, test/live switch, account page, APK without prices, one-time sign-in link, auto unlock, price scan test |
| R Update notifications | Not started | | Web popup with Later, APK checks every 6 h, release push + inbox, versions in admin |
| A Sign-in | Not started | | Debug key fingerprint, account linking, tests |
| B Logging | Partial | Planner item model (`ScheduleItem` in `src/domain/models.ts`), rules test | Planner add/edit/skip/repeat/reschedule UI, barcode |
| C Reminders | Mostly done | Domain logic + 15 tests (`src/domain/reminders.ts`); device scheduling, web while open (`src/data/reminders.ts`); Settings card (`src/features/settings/ReminderSettings.tsx`); native buttons Add water / Snooze / Done without opening the app (`android/.../notify/`); channels in 10 languages; server push names a channel (`functions/src/lib/push.ts`); web push via FCM (`src/data/push.ts`, `src/sw.ts`); tier default free (policy, PRD, CLAUDE.md, Plans) | Notification primer at the right moment, emulator tests, other languages |
| D Live notification | Mostly done | Native ongoing notification with system timer and Pause / Resume / Stop (`LiveNotification.java`), replaces the GPS service notification; shared live store (`src/data/notify.ts`); Nova Bar pill with pause/resume; daily steps + calories option | Emulator test |
| E Progress photos | Partial | Data layer (`src/data/progressPhotos.ts`), Firestore + Storage rules with tests, export links, screenshot block (FLAG_SECURE) | Screen (timeline, compare, blur), strings |
| F PDF reports | Not started | | |
| G Voice | Not started | | |
| H Performance | Not started | | |
| I Rest of PRD | Not started | | AI hub + generators, planner, languages, accessibility |
| Test plan / results | Not started | | |
| Release 2.1.0 | Not started | | |

Checks at the last commit: app lint clean, 210 unit tests, 60 rules tests, functions lint clean, Android Java compiles.
