# FitMe behavioural design review

23 December 2026. Each engagement feature was checked against: does it help, does it press, does it shame, can the person control it, is the progress true.

| Feature | Helps | Pressure or guilt | User control | Verdict |
|---|---|---|---|---|
| FitMe Points | Rewards showing up, not results | None: no loss, no countdown, capped once a day | Nothing to switch off because nothing is pushed; one quiet message | Keep |
| Steady week (5 of 7 days) | Allows rest and sick days | A full 7-day streak was rejected: it punishes one missed day | - | Keep |
| No points for eating less, weight loss or extra exercise | Protects people at risk of restriction or over-exercise | - | - | Enforced by a test |
| Food-logging streak tile ("Streaks and badges") | Existing feature | Shows a count only; the empty text is "Every day counts. Pick up where you left off." | - | Keep; no loss message exists |
| Reminders | Existing; each category can be switched off, quiet hours exist, the walk nudge stops when the goal is reached | No marketing notifications (stated in the permission text) | Full | Keep |
| Notification centre | Lets a person find a reminder again | Unread dot only; no number badge on the app icon was added | Clear all | Keep |
| Dual calorie ring | True picture of food and activity | The activity goal is reachable by design (see `FITME_HOME_DASHBOARD_UX.md`) | - | Keep |
| Profile completeness | Says why details matter | Percentage could nag; it disappears at 100 % and never blocks anything | - | Keep, watch |

## Rejected ideas

- Points taken away for missed days, "you are about to lose your streak" notices, leaderboards against other people, bonus points for staying under the calorie target, points per extra 1,000 steps.

## Not done

- Weekly reflection summary and optional habit suggestions were asked for in the brief. The existing daily report and Progress screen cover part of it; a weekly reflection is NOT STARTED.
