# FitMe wearable integration (Phase 5, version 2.7.0)

> Newer vendor facts (December 2026) are in `FITME_WEARABLE_COMPATIBILITY.md`; that page wins where the two differ.

Status of every row below: **AWAITING HARDWARE VERIFICATION**. FitMe has no real watch, ring or phone with these
apps in the test lab. Nothing here is claimed as working until a real device test is written in
`docs/FITME_DEVICE_TEST_REPORT.md`.

The "Route" columns come from each vendor's own public documentation, checked up to the time of writing. Vendors
change what they share, so every row must be re-checked on a real device before launch.

## 1. How FitMe reads watch data

FitMe never connects to a watch directly over Bluetooth. It uses only official, current routes:

| Route | Where | Code | Status |
|---|---|---|---|
| Health Connect (Android 9+; built in on Android 14+) | Phone | `src/data/healthSync.ts` through `@capgo/capacitor-health` | IMPLEMENTED, AWAITING HARDWARE VERIFICATION |
| Apple HealthKit (iPhone, includes Apple Watch) | Phone | same file, iOS side | IMPLEMENTED; no iOS build yet (no Mac or Apple account) - BLOCKED |
| Phone step counter (Recording API or step sensor on Android, CoreMotion on iOS) | Phone | `src/data/steps.ts`, native plugin `FitMeSteps` | IMPLEMENTED, AWAITING HARDWARE VERIFICATION |
| Vendor cloud APIs (Garmin, Oura, WHOOP, Fitbit, Polar, Suunto, Withings) | Server | `functions/src/wearables/openWearables.ts`, UI `src/features/settings/CloudWearables.tsx` | IMPLEMENTED, hidden behind the `cloudWearables` flag; BLOCKED (credentials, and billing is off) |
| Wear OS Health Services (an app on the watch) | Watch | not built | NOT STARTED (needs a watch app; not planned for 2.x) |
| Bluetooth heart-rate straps (official GATT Heart Rate profile) | Phone | not built | NOT STARTED |

Google Fit APIs are **not** used. Google deprecated them and is shutting them down; Health Connect replaces them.

### Adapter architecture

`src/data/wearables/index.ts` defines one interface, `WearableAdapter`:

```ts
interface WearableAdapter {
  id: 'healthPlatform' | 'phoneSensor';
  recordPrefix: 'device-' | 'phone-';
  status(): Promise<{ available: boolean; connected: boolean; lastSyncAt: number | null }>;
  connect(): Promise<'granted' | 'denied' | 'unavailable'>;
  disconnect(): Promise<void>;
  sync(days: number): Promise<number>;
}
```

- `healthPlatform` wraps Health Connect / HealthKit. One adapter covers every watch whose app shares data with the
  phone's health platform.
- `phoneSensor` wraps the phone's own step counter.
- `syncAll(days)` syncs each connected adapter. If one fails, the others still run.
- Cloud vendors run on the server. The server writes records with the id prefix `cloud-`.

**Deduplication.** Every adapter writes its own record per day (`device-{date}`, `phone-{date}`, `cloud-{date}`,
`manual-{date}`). FitMe never adds sources together, because a watch and a phone count the same walk.
`pickDaily()` in `src/domain/steps.ts` picks one source per day in this order:

1. Health platform. Health Connect and HealthKit already merge watch and phone, using their own priority and time
   overlap.
2. Cloud wearable.
3. This phone.
4. Manual entry.

Unit tests are in `src/domain/__tests__/steps.test.ts` and `heart.test.ts`.

## 2. Capability matrix

Legend:

- **HC** = Health Connect.
- **AH** = Apple Health.
- "Through the health app" = the vendor app writes to HC/AH, and FitMe reads it there.
- "Not confirmed" = the vendor does not document this. It may work. It must be tested on a device.

| Brand | Connection method (Android / iPhone) | Official API / SDK | Metrics FitMe can read via the route | Permissions | Historical data | Live data | Sync frequency | Limitations | India availability | Credentials needed | Pricing |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Samsung Galaxy Watch | Samsung Health → HC / not possible (Galaxy Watch does not pair with iPhone) | Health Connect; Samsung Health Data SDK (partner programme) | Steps, distance, calories, heart rate, resting HR, sleep, exercise, weight, SpO2 (where Samsung shares it) | Health Connect read permissions, asked in context | HC keeps 30 days before the first grant; FitMe reads 7 days per sync | No (HC is not a live stream) | When FitMe opens or the user taps Sync | Some Samsung metrics (for example stress, body composition) may not be shared to HC | Yes | None for HC; Samsung partnership for the SDK | Free |
| Google Pixel Watch | Fitbit app → HC / not possible | Health Connect; Wear OS Health Services (watch app) | Steps, distance, calories, heart rate, resting HR, HRV, sleep, SpO2, exercise | HC | As above | No | As above | Depends on Fitbit app HC sharing | Yes | None | Free |
| Fitbit | Fitbit app → HC / Not confirmed (Fitbit does not document AH sharing) | Fitbit Web API (moving to the Google Health API) | Steps, distance, calories, heart rate, sleep, SpO2 (via HC) | HC; OAuth for cloud | Cloud: long history | No | Cloud: webhook or periodic | Fitbit Web API is being replaced; plan for the Google Health API | Yes | **BLOCKED:** register an app at the Fitbit/Google developer console → OAuth client ID + secret | Free API, rate limited |
| Xiaomi Smart Band / Watch | Mi Fitness → HC / Mi Fitness → AH | Health Connect, HealthKit (no public cloud API) | Steps, heart rate, sleep, weight (as shared by Mi Fitness) | HC / AH | As above | No | As above | Older bands on the Zepp Life app share differently | Yes | None | Free |
| Amazfit | Zepp → HC / Zepp → AH | Health Connect, HealthKit (no general public cloud API) | Steps, distance, calories, heart rate, sleep, workouts | HC / AH | As above | No | As above | Sharing must be switched on in Zepp | Yes | None | Free |
| Garmin | Not confirmed for HC / Garmin Connect → AH | Garmin Connect Developer Program (Health API, Activity API) | Via AH: steps, heart rate, workouts, sleep. Via cloud: daily summaries, sleep, HRV, stress, Body Battery | AH; OAuth for cloud | Cloud: long history | No | Cloud: push/ping notifications | HC sharing from Garmin is not documented - test on device | Yes | **BLOCKED:** apply to the Garmin Connect Developer Program (business use case) → consumer key + secret | Free for approved partners |
| Noise | Not confirmed / Not confirmed | None public | Unknown until tested | - | - | No | - | NoiseFit health-platform sharing is not documented | Yes (Indian brand) | None known | - |
| boAt | Not confirmed / Not confirmed | None public | Unknown until tested | - | - | No | - | boAt Crest health-platform sharing is not documented | Yes (Indian brand) | None known | - |
| OnePlus Watch | OHealth → HC / not possible | Health Connect | Steps, heart rate, sleep, workouts (as shared) | HC | As above | No | As above | Depends on OHealth version | Yes | None | Free |
| Apple Watch | not possible / Apple Health | HealthKit | Steps, distance, calories, heart rate, resting HR, HRV, SpO2, breathing rate, sleep stages, wrist temperature, exercise minutes, workouts, weight, body fat | HealthKit (iOS never tells an app which reads were refused) | AH: all history the user allows | No | When FitMe opens or the user taps Sync | Needs an iOS build: BLOCKED (no Mac / Apple Developer account in this environment) | Yes | Apple Developer account for the build | Apple Developer Program fee |
| WHOOP | WHOOP → HC / WHOOP → AH | WHOOP Developer Platform API | Heart rate, HRV, sleep, workouts (via HC/AH); recovery and strain via cloud | HC / AH; OAuth for cloud | Cloud: history | No | Cloud: webhooks | Recovery and strain are WHOOP scores and must be labelled "Provider-derived" | Limited (import) | **BLOCKED:** register at the WHOOP developer dashboard → OAuth client ID + secret | Free API |
| Oura Ring | Oura → HC / Oura → AH | Oura API v2 | Heart rate, HRV, sleep, temperature (via AH), steps; readiness via cloud | HC / AH; OAuth for cloud | Cloud: history | No | Cloud: webhooks | Readiness is an Oura score: label it "Provider-derived" | Yes (import) | **BLOCKED:** register an Oura API application → OAuth client ID + secret | Free API (Oura membership needed on the user's side) |

### What the owner must apply for (cloud routes)

The cloud routes are optional. Most watches already work through Health Connect or Apple Health.

1. **Garmin:** Garmin Connect Developer Program application (Health API). You get a consumer key and secret.
2. **Fitbit / Google:** a developer app with OAuth 2.0 client ID and secret, and a redirect URL on `fit-me1.web.app`.
3. **WHOOP:** a developer dashboard app with client ID and secret, plus a webhook URL.
4. **Oura:** an API application with client ID and secret.
5. **Firebase billing (Blaze plan) turned on for `fit-me1`.** Cloud Functions cannot run without it. All cloud
   routes depend on this.

Keys go only into Firebase Secret Manager, never into the app.

## 3. In-app user interface

All of this is in **Settings → Connected devices** (`#devices`).

- **Health Connect / Apple Health:**
  - connect, disconnect and "Manage permissions" (opens the platform screen)
  - the status badge, last sync time and the list of permissions (allowed / not allowed)
  - "Sync now", with errors shown as a friendly toast
  - **sync history** (the last 10 syncs: time, days synced, or "Did not sync")
- **This phone:** the on-device step counter switch, with the motion permission explained first.
- **Cloud watches:** connect / disconnect / sync. Hidden until the admin turns on the `cloudWearables` flag.
- **Which watches work with FitMe:** every brand above, with its route on Android and iPhone, a step-by-step
  "how to" for this phone, and the badge "Awaiting hardware check".
- Permissions are asked in context with a short reason first (`PermissionPrimer`).
- Android shows the privacy policy when the user taps "Why does FitMe need this?" in Health Connect. This uses the
  intent `ACTION_SHOW_PERMISSIONS_RATIONALE` / `VIEW_PERMISSION_USAGE` handled in `MainActivity.java`.

## 4. Android manifest

`android/app/src/main/AndroidManifest.xml` declares **read-only** Health Connect permissions:

- steps, distance
- active calories, total calories
- heart rate, resting heart rate, heart rate variability
- oxygen saturation, respiratory rate
- sleep, exercise
- weight, body fat

Every write permission is removed. The same list must be declared in the Play Console "Health apps" form.
