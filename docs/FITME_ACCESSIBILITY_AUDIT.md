# FitMe accessibility audit (product review)

23 December 2026.

## Automatic checks

| Check | Result |
|---|---|
| axe on the signed-in app: iPhone 13 light and dark, iPad portrait and landscape, desktop light and dark | First run on this branch: 6 violations, all the same one (calorie card list, D-12). After the fix: **no violations** |
| Keyboard-only run through the app (`e2e/a11y-keyboard.cjs`) | PASS |
| Controls without a name | 0 of 547 listed controls on 21 screens (`docs/ui-audit.json`) |

## Hands-on checks

| Topic | Finding | Status |
|---|---|---|
| People who cannot read English | Language is chosen first, each language in its own script, with the screen changing at once | New |
| Icons alone | The new screens pair every icon with words (bell has a spoken label and a visible title in its sheet; the Points tile has its name) | OK |
| Colour alone | Ring rows have words next to the coloured dots; "Earned today" is written, not only a green tick | OK |
| Screen-reader labels for the rings | "Food: 0 of 2,164 kcal eaten", "Activity: 0 of 600 kcal burned" | New |
| Touch size | Small buttons keep 36 px looks with a 48 px tap area; switches are one 48 px row with their label; language buttons are 56 px | Improved |
| Text overflow in five Indian languages at 360 px | No sideways scrolling on Home, Food, Water, Heart, Settings after D-09 | Checked |
| Unread notifications | Dot plus spoken count | OK |
| Dialogs | Sheets trap focus, close with Escape and now with the phone's Back button | Improved |
| Low digital literacy | Plain words: "Notifications", "Your data", "Still to add"; no technical terms on the new screens | Reviewed |

## Not checked

- A real screen reader (TalkBack, VoiceOver) on a device.
- Larger system text sizes on a phone (the earlier 130 % check in Phase 8 was not repeated).
- Right-to-left layout of the new screens (Arabic has the language screen texts; the layout uses start/end spacing but was not looked at).

## Open

- Inline text links such as "Go to Privacy" are 15 to 16 px high. They sit inside sentences, where a larger target would break the text flow.
- The coach button can cover the lowest control at the right edge (O-05).
