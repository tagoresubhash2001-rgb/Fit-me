# FitMe wearable compatibility

Checked against vendor pages in December 2026. **No watch has been tested with FitMe.** Every row is AWAITING HARDWARE VERIFICATION. Where this page and
`FITME_WEARABLE_INTEGRATION.md` differ (Garmin, Fitbit, OnePlus), this page is newer. The app list is `src/domain/wearables.ts`.

FitMe never talks to a watch directly. The watch's own app must share with Health Connect (Android) or Apple Health (iPhone). A brand is shown as
"Data received" only after its records really arrived.

## Classes

- **A** Health Connect. **B** Vendor's official cloud. **C** Apple Health. **D** Needs the vendor's own phone app. **E** Not possible or not confirmed.
- Every brand is also D, except Apple Watch.

| Watch | Android | iPhone | What the vendor shares | Not shared |
|---|---|---|---|---|
| Samsung Galaxy Watch | A (Samsung Health) | E (does not pair) | Steps, heart rate, sleep, exercise, SpO2, blood pressure, glucose, weight, body fat, height | HRV is not in Samsung's table; heart rate is not sent at once |
| Google Pixel Watch | A (Google Health app, earlier Fitbit) | E | Through the same app as Fitbit | Not checked per type |
| Fitbit | A | E (not confirmed) | Same | Same |
| Garmin | A (Garmin Connect) | C | Steps, calories, distance, heart rate, sleep, weight, body fat, floors | HRV status, training load |
| Amazfit | A (Zepp) | C | Steps, heart rate, sleep, calories, SpO2 on some models (secondary sources) | Stress, PAI |
| Xiaomi | A (Mi Fitness) | C | Per Mi Fitness settings | Not checked per type |
| OnePlus | E (no official confirmation for OHealth) | E | - | - |
| Noise | E on Android (not confirmed) | C (App Store listing) | - | - |
| boAt | E on Android (not confirmed) | C (App Store listing) | - | - |
| Apple Watch | E | C | Everything the person allows | - |
| WHOOP | A | C | Sleep, workouts and more | HRV to Apple Health; continuous heart rate through its cloud |
| Oura | A | C | Some data needs a membership | - |

## Vendor clouds (class B)

| Vendor | Access | Cost and limits | Decision |
|---|---|---|---|
| Fitbit Web API | Switched off on 30 October 2026 according to its developer page (another Google page said September) | - | Excluded |
| Google Health API (replaces it) | Google sign-in project, app verification, restricted data | Yearly security assessment, about 500 to 4,500 US dollars; user cap while unverified. Rate limits not checked | Later. Needs the owner's approval of the cost |
| Garmin | Business application must be approved | Free for approved partners (from our earlier notes, not checked again) | Later |
| WHOOP, Oura | Developer registration | API free (earlier notes); limits not checked | Later |
| Samsung Health Data SDK | Partnership needed to publish | - | Excluded; Health Connect covers it |
| Google Fit | No new sign-ups since May 2024, supported until the end of 2026 | - | Excluded. FitMe does not use it |

The server part for vendor clouds already exists, is switched off and has no keys. It was not changed.

## Sources

- Samsung: developer.samsung.com/health/blog/en/accessing-samsung-health-data-through-health-connect
- Fitbit and Google: dev.fitbit.com/build, developers.google.com/health/about, developers.google.com/health/app-verification, support.google.com/googlehealth/answer/14236613
- Google Fit: the migration FAQ on developer.android.com
- Garmin: androidcentral.com and garminrumors.com (news sites, not Garmin itself)
- Xiaomi: mi.com/global/support/article/KA-108960
- WHOOP: whoop.com/thelocker/access-your-whoop-data-with-new-integrations-data-export-options
- Oura: ouraring.com/integrations
- Play rules: support.google.com/googleplay/android-developer/answer/12991134
