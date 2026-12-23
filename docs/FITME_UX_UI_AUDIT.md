# FitMe UX and UI audit (product review)

23 December 2026. The approved look was kept: no colour, font, logo or layout system was changed. Changes were made only where a fault in use was shown.

## Questions asked of every screen

Can a new person understand it in a few seconds? Is the main action obvious? Is anything shown twice or missing? Does every action answer back?

| Screen | Finding | Action |
|---|---|---|
| First run | No way to pick a language without reading English | New language screen |
| Sign in | Errors in English for Indian-language users | Translated |
| Home | Three notices before the calorie card on a phone; burned energy only a number | Reordered on phones; dual ring with legend |
| Home | "Upgrade", "Free plan", "Pro" although everything is meant to be free | Not changed (owner decision, O-11) |
| Header | Bell missing until a message exists | Always shown, with empty state |
| Food | Tamil: screen wider than the phone | Buttons shorten long labels |
| Health | Kannada and Malayalam: headings English | Translated |
| Settings | No answer to "what do you keep about me?" | Your data card |
| Settings | No hint why targets are "general" | Profile completeness card |
| Plans | A button that did nothing | Removed there |
| Sheets (Android) | Back button without a rule | Closes the sheet |
| All small buttons | 36 px touch height | 48 px tap area, same look |

## Consistency check of the new parts

| Part | Uses existing pieces |
|---|---|
| Language screen | `BrandLogo`, `Button`, card radius and border tokens |
| Notification centre | Existing `Sheet`, `EmptyState`, `IconButton`, `Button` |
| Points | `Card` tile like the other Home tiles, `Sheet`, `EmptyState`, lucide `Award` icon (no star or sparkle icons, as the project rules demand) |
| Dual ring | Existing `ProgressRing` with one new option; colours from the existing calorie and step tokens |
| Your data, profile completeness | `Card`, `CardHeader`, `ProgressBar` |

## States checked for the new parts

| Part | Empty | Loading | Error or offline | Success |
|---|---|---|---|---|
| Bell | Text explains what will appear | - | List simply stays as last known | Dot disappears after opening |
| Points | "No points yet" with how to start | Skeleton | "Points will show when you are online" | One message, tick on the rule |
| Your data | 0 records | Skeleton | "Shown when online" | Counts |
| Language | Phone language preselected | Button shows progress while the language loads | Storage blocked: screen skipped | Screen switches language at once |

## Open

O-05 coach button overlap, O-06 browser wording, O-07 empty tile place, onboarding length (9 steps, all profile steps skippable).
