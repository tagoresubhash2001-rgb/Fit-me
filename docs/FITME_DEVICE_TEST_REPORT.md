# FitMe device test report

This file records **real** tests on real phones, watches and rings. A row moves from AWAITING HARDWARE
VERIFICATION to DEVICE VERIFIED only when someone has done the test on the hardware and written down:

- the date
- the device and OS version
- the app versions
- what was seen

Nothing here has been tested on hardware yet. The build environment has no phone, watch or ring.

## How to test one device (for whoever has the hardware)

1. Install the FitMe Android app (debug or release APK) on the phone.
2. In the watch brand's app, turn on sharing with Health Connect (Android) or Apple Health (iPhone).
3. In FitMe, go to Settings → Connected devices and connect Health Connect / Apple Health. Allow all the permissions.
4. Walk about 500 steps with the watch. Then tap **Sync now**.
5. Check each of these:
   - Health → Steps shows the same day total as the watch app (within the watch app's own rounding).
   - The source badge names the health app.
   - Heart rate, sleep and the other "Body and recovery" rows show values with a date. Missing ones say "Not
     available from your device".
6. Write the result in the table below.

## Results

| Item | Device | Status | Date | Notes |
|---|---|---|---|---|
| Health Connect read (steps, distance, calories, HR, resting HR, HRV, SpO2, breathing rate, sleep, exercise, weight, body fat) | Any Android 9+ phone | AWAITING HARDWARE VERIFICATION | - | Code path built and unit tested; the CI Android emulator has no Health Connect data |
| Health Connect permission rationale opens the privacy policy | Android 14+ | AWAITING HARDWARE VERIFICATION | - | `MainActivity.showPrivacyIfAsked` |
| Hourly steps (Health Connect / Apple Health) | Android / iPhone | AWAITING HARDWARE VERIFICATION | - | |
| Phone step counter (Recording API / step sensor) | Android phone | AWAITING HARDWARE VERIFICATION | - | |
| Apple HealthKit (all types) | iPhone + Apple Watch | BLOCKED | - | No iOS build: needs a Mac and an Apple Developer account |
| Samsung Galaxy Watch via Samsung Health | Galaxy Watch | AWAITING HARDWARE VERIFICATION | - | |
| Google Pixel Watch via Fitbit | Pixel Watch | AWAITING HARDWARE VERIFICATION | - | |
| Fitbit via Fitbit app | Fitbit tracker | AWAITING HARDWARE VERIFICATION | - | |
| Xiaomi via Mi Fitness | Smart Band | AWAITING HARDWARE VERIFICATION | - | |
| Amazfit via Zepp | Amazfit watch | AWAITING HARDWARE VERIFICATION | - | |
| OnePlus Watch via OHealth | OnePlus Watch | AWAITING HARDWARE VERIFICATION | - | |
| Garmin via Garmin Connect | Garmin watch | AWAITING HARDWARE VERIFICATION | - | Health Connect sharing not documented by Garmin |
| Noise via NoiseFit | Noise watch | AWAITING HARDWARE VERIFICATION | - | Sharing not documented |
| boAt via boAt Crest | boAt watch | AWAITING HARDWARE VERIFICATION | - | Sharing not documented |
| WHOOP via WHOOP app | WHOOP band | AWAITING HARDWARE VERIFICATION | - | |
| Oura via Oura app | Oura Ring | AWAITING HARDWARE VERIFICATION | - | |
| Cloud APIs (Garmin, Fitbit, WHOOP, Oura, Polar, Suunto, Withings) | - | BLOCKED | - | Vendor credentials and Firebase billing needed |
| Blood glucose from Health Connect (meter or CGM app) | Android phone + glucose app | AWAITING HARDWARE VERIFICATION | - | `READ_BLOOD_GLUCOSE` declared; stored as Device-derived |
| CGM (Dexcom, Abbott Libre) direct | - | BLOCKED | - | Dexcom needs developer/partner credentials; Abbott has no open official API |
| Medicine reminders survive a phone reboot | Android phone | AWAITING HARDWARE VERIFICATION | - | Plugin restore receiver on BOOT_COMPLETED; exact alarms only when allowed |
