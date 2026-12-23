# FitMe 300-role review

23 December 2026. These are review viewpoints applied by one assistant, not 300 people. No viewpoint is claimed to have run a separate real-world test. Where several viewpoints asked the same question and reached the same finding, they share one row; the role numbers from the brief are listed so that every one of the 300 can be traced. Evidence names a test, a run or a file. Status uses PASS, PARTIAL, FAIL, BLOCKED, NOT DONE.

## A. Product strategy and management (roles 1 to 20)

| Roles | Area | Question | Finding | Risk | Decision | Evidence | Status |
|---|---|---|---|---|---|---|---|
| 1, 2, 5, 14, 18 | Whole product | What must a first-time Indian-language user achieve in the first minute? | Could not reliably: language was a corner menu and much text was English | Early drop-off | Language first; translate core screens | `journeys.cjs` five languages | PASS |
| 3, 4, 10, 19 | Requirements | Are the 27 required features defined? | Only titles were supplied | Building the wrong detail | Asked the owner; built from titles | Thread message | PARTIAL |
| 6, 9, 11, 12 | Roadmap | What cannot be finished in one round? | Full translation, device proof, rewards | Over-promising | Listed as open with owners | Defect register O-01 to O-13 | PASS |
| 7, 8, 15, 16 | Discovery | Which existing features already meet the brief? | Water, profile editing, permissions, export, deletion, food history | Rebuilding what works | Audit, do not rebuild | `FITME_WATER_TRACKING.md` and others | PASS |
| 13, 17, 20 | Retention | Why would a person return? | Diary only | Weak habit | Points with humane rules | `FITME_POINTS_AND_REWARDS.md` | PASS |

## B. UI design and visual experience (21 to 40)

| Roles | Area | Question | Finding | Decision | Evidence | Status |
|---|---|---|---|---|---|---|
| 21 to 25, 33, 37 | Home | Is the main card first? | No, on phones | Reordered on phones | Screenshot, emulator check | PASS |
| 26, 35, 36 | Feedback | Does every action answer? | New parts: yes (toast, tick, dot) | - | `engage.cjs` | PASS |
| 27, 28, 40 | Design system | Do new parts use existing tokens and pieces? | Yes | No new colours or fonts | `FITME_UX_UI_AUDIT.md` | PASS |
| 29, 34 | Type and layout in Indian scripts | Does text overflow? | Tamil Food screen overflowed | Buttons shorten labels | `journeys.cjs` | PASS |
| 30, 38, 39 | Colour and charts | Is the ring readable without colour? | Needed words | Legend and spoken labels | axe, screenshot | PASS |
| 31 | Icons | Any star or sparkle icon? | None added (`Award`, `Bell`, `Database`) | - | `no-sparkles.test.ts` in the app suite | PASS |
| 32 | Hierarchy | Too many tiles? | Nine tiles, one empty place | Left; cosmetic | O-07 | PARTIAL |

## C. UX and human-computer interaction (41 to 60)

| Roles | Area | Question | Finding | Decision | Evidence | Status |
|---|---|---|---|---|---|---|
| 41 to 44, 47, 48 | Flows | Any dead end or dead button? | One dead button (Plans) | Removed there | UI audit, hand check | PASS |
| 45, 46 | Navigation | Is Back predictable on Android? | No rule for sheets | Back handler | Emulator | PASS |
| 49, 50, 59 | Load on the person | Is onboarding too long? | 9 steps, profile steps skippable | Kept; noted | `FITME_ONBOARDING_AUDIT.md` | PARTIAL |
| 51, 52 | First run | What covers the first screen on Android? | Battery tip in English | Waits for the language | Emulator screenshots | PASS |
| 53, 54 | Forms and errors | Are errors in the person's language? | No | Translated | `locales.test.ts` | PASS |
| 55, 56 | Empty states | Do new parts explain themselves when empty? | Yes | - | `engage.cjs` | PASS |
| 57, 58 | Words | Plain language? | "Messages" was unclear for reminders | "Notifications" | - | PASS |
| 60 | Method | Was every control exercised? | 547 listed, 288 pressed singly | Others are inputs, shell duplicates or session-ending | `docs/ui-audit.json` | PASS |

## D. Psychology and behavioural science (61 to 80)

| Roles | Question | Finding | Decision | Evidence | Status |
|---|---|---|---|---|---|
| 61, 64, 72, 78 | Does the reward build a routine without pressure? | Daily caps, no loss | Keep | `points.test.ts` | PASS |
| 62, 66, 71 | Can a goal mislead? | A whole-day activity goal looks unreachable without a watch | Goal by data source | `energy.test.ts` | PASS |
| 63, 76, 77 | Guilt or shame anywhere? | None in new texts; old streak text is kind | Keep | Text review | PASS |
| 65, 73, 74, 75 | Autonomy | Nothing is forced; reminders are user-controlled | Keep | Settings | PASS |
| 67, 68, 79 | Dark patterns | None added; several rejected | Recorded | `FITME_BEHAVIORAL_DESIGN.md` | PASS |
| 69, 70, 80 | Over-use risk | No engagement loop that grows with screen time; one check per app open | Keep | Code | PASS |

## E. Health, nutrition and fitness (81 to 100)

| Roles | Question | Finding | Decision | Evidence | Status |
|---|---|---|---|---|---|
| 81 to 83, 94, 95 | Do regional foods resolve to the right dish? | Yes for Telugu, Tamil, Hindi, Kannada; Malayalam failed | Malayalam fixed | `foodSearch.test.ts` | PASS |
| 84 to 86, 99 | Does any reward push over-exercise? | No | Enforced by test | `points.test.ts` | PASS |
| 87, 88 | Sleep and water | Present and honest about source | - | `FITME_HEALTH_OVERVIEW.md` | PASS |
| 89, 91, 92, 100 | Is any device value invented or called live? | No | - | `health.cjs`, `journeys.cjs` | PASS |
| 90, 93 | Weight change as a goal for points? | Rejected | - | Decision D6 | PASS |
| 96, 97, 98 | Safety texts | Urgent-care and no-dose texts now translated; need a medically aware reviewer | Open O-03 | - | PARTIAL |
| 81, 100 | Live food values | Carbohydrate fault still live | Open O-01 | - | FAIL (live), fixed in code |

## F. Software architecture and development (101 to 120)

| Roles | Question | Finding | Decision | Evidence | Status |
|---|---|---|---|---|---|
| 101 to 105, 115, 116 | Was anything duplicated? | No: inbox reused, Settings reused, one ring component | - | Decision register | PASS |
| 106 | Android | Runs on the Android 16 emulator with all new parts | - | 6 of 6 | PASS |
| 107 | iOS | Not built | - | - | BLOCKED |
| 109, 110, 117 | Data model | One new subcollection, one widened rule | Documented | Change register | PASS |
| 111, 112, 113 | Server trust | Points decided on the server | - | Integration test | PASS |
| 114 | State | Points listeners and a debounced claim | - | Code review | PASS |
| 118, 119 | Build and release | No workflow, Android or iOS file changed; test scripts for Android updated and tried locally | - | `git diff --name-only` | PASS |
| 120 | Debt | Old `devices-flow.cjs` outdated | Open O-10 | - | PARTIAL |

## G. Testing and quality assurance (121 to 140)

| Roles | Finding | Evidence | Status |
|---|---|---|---|
| 121, 125, 140 | Unit and regression suites pass | 480 app, 219 server | PASS |
| 122 to 124, 128 to 131 | Hands-on runs in Chrome and on the emulator | `FITME_MANUAL_TEST_CASES.md` | PASS |
| 126, 127 | Integration with fresh emulators | 36 of 36 | PASS |
| 132 | Accessibility | axe clean after D-12 | PASS |
| 133 | Other browsers | Firefox and Safari engines run only in CI | NOT DONE here |
| 134, 135 | Devices | Emulator only | BLOCKED |
| 136 to 139 | Negative, boundary, state, error | Rules attempts, offline, double claim, deleted evidence, future time | PASS |

## H. Performance and reliability (141 to 160)

| Roles | Finding | Evidence | Status |
|---|---|---|---|
| 141 to 143, 149, 150 | Screen timings unchanged | 3 runs each | PASS |
| 151 | Bundle +1.6 KB at start; translations load per language | Build sizes | PASS |
| 145, 146, 152 | New reads and writes are bounded | `FITME_PERFORMANCE_AUDIT.md` | PASS |
| 153 | Offline write and resync | `journeys.cjs` | PASS |
| 144, 147, 148 | Phone CPU, memory, battery | - | BLOCKED |
| 154 to 160 | Live monitoring, crash data, scaling | Not in scope of a branch that is not deployed | NOT DONE |

## I. Security, privacy and compliance (161 to 180)

| Roles | Finding | Evidence | Status |
|---|---|---|---|
| 161 to 163, 168, 175, 176 | Cross-user access refused; points cannot be written by any client | 86 rules tests | PASS |
| 166, 167, 169, 170 | New server action needs sign-in, takes no input, rate limited | Code, integration test | PASS |
| 164, 165, 177 | Events carry no health data; no opt-out yet | `track.test.ts` | PARTIAL |
| 171, 172 | No secret added | Scan | PASS |
| 173, 174 | Threat: forged FitMe message through the widened inbox rule | Refused | Rules test | PASS |
| 178, 179 | Export and deletion cover the new data, except the in-app fallback for points | Change register | PARTIAL |
| 180 | Known package notices unchanged | npm audit | PARTIAL |

## J. Localization and accessibility (181 to 200)

| Roles | Finding | Evidence | Status |
|---|---|---|---|
| 181, 182, 199 | Language chosen first; placeholders checked by test | `LanguageFirst.test.tsx`, `locales.test.ts` | PASS |
| 183, 184, 185 | Telugu, Tamil, Hindi at 83 % | Coverage table | PARTIAL |
| 186, 187 | Kannada, Malayalam at 64 % | same | PARTIAL |
| 188, 198 | English copy plain and short | Review | PASS |
| 189, 190, 200 | No native review | O-03 | NOT DONE |
| 191, 192 | Scripts render; overflow fixed | `journeys.cjs` screenshots | PASS |
| 193 | Real screen reader | - | BLOCKED |
| 194 to 197 | Keyboard, contrast, touch size | axe, a11y run, tap-area check | PASS |

## K. Growth, marketing and business (201 to 220)

| Roles | Finding | Evidence | Status |
|---|---|---|---|
| 201, 202, 206, 207, 220 | A measurable funnel now exists | `track.ts` | PASS (not seen live) |
| 203 to 205, 208 | No advertising use of data | Code | PASS |
| 209 to 212 | Notification centre supports returning; no extra pushes | `engage.cjs` | PASS |
| 213 to 219 | Referral, community, segmentation | - | NOT DONE (out of this round) |

## L. Customer experience and support (221 to 230)

| Roles | Finding | Status |
|---|---|---|
| 221 to 227 | "Where did my reminder go?" and "What do you keep about me?" now have answers in the app | PASS |
| 228 to 230 | Help centre content not reviewed | NOT DONE |

## M. Data, analytics and AI (231 to 250)

| Roles | Finding | Evidence | Status |
|---|---|---|---|
| 231 to 238 | Event names fixed and tested; counts in Your data come from the database | `track.test.ts`, browser check | PASS |
| 243, 244, 245 | Search relevance for the brief's examples | Food audit table | PASS |
| 246 | Real speech | - | BLOCKED |
| 247 | Real photo AI | - | BLOCKED |
| 239 to 242, 248 to 250 | No new model, recommendation or personalisation was added | - | NOT APPLICABLE |

## N. Device and integration engineering (251 to 265)

| Roles | Finding | Status |
|---|---|---|
| 251, 262, 264 | Health Connect path unchanged since its emulator proof; the app with all new parts runs on the emulator | PASS (emulator) |
| 252 | HealthKit | BLOCKED |
| 253, 256 to 261, 265 | Real watches | BLOCKED |
| 254 | Bluetooth | NOT PLANNED |
| 255 | Google Fit | Excluded |
| 263 | Background work: reminder history is written only when the app sees the reminder | PARTIAL (not on a device) |

## O. Operations, governance and release (266 to 285)

| Roles | Finding | Status |
|---|---|---|
| 266 to 270, 284, 285 | Nothing pushed, deployed or published; release order written | PASS |
| 271, 272 | A pull request will publish a website preview; a version change publishes the Android app | Stated to the owner |
| 273 to 275 | No infrastructure or cost change; one more callable function action | PASS |
| 276 to 280 | 29 reports; decisions recorded | PASS |
| 281 to 283 | Rollback: all new fields and collections are optional; the previous commit can be redeployed | PASS (not exercised) |

## P. Advanced product review (286 to 300)

| Role | Finding | Evidence | Status |
|---|---|---|---|
| 286 First-time user | Reaches Home with the calorie card visible | Emulator | PASS |
| 287 Non-English user | Telugu, Tamil, Hindi: 0 English words on Home, Food, Water, Heart | `journeys.cjs` | PASS |
| 288 Low digital literacy | New screens use everyday words | Review | PARTIAL (no user test) |
| 289 Older adults | Larger tap areas; text size unchanged | - | PARTIAL |
| 290 Accessibility edge cases | List markup fault found and fixed | axe | PASS |
| 291 Slow internet | Not simulated | - | NOT DONE |
| 292 Low-end Android | - | - | BLOCKED |
| 293 Battery | - | - | BLOCKED |
| 294 Data use | About 12 KB more for a Telugu user | Build sizes | PASS |
| 295 Offline | Write queue works | `journeys.cjs` | PASS |
| 296 Adversarial use | Points cannot be written, doubled or claimed from deleted entries | Tests | PASS |
| 297 Edge cases | Year-end week key, sedentary with no watch, storage blocked | Unit tests | PASS |
| 298 Consistency | One list for notifications; one profile place | Review | PASS |
| 299 End-to-end | 30 journeys: 22 pass, 5 partial, 3 blocked | Journeys report | PARTIAL |
| 300 Final acceptance | See `FITME_RELEASE_READINESS.md` | - | PARTIAL |
