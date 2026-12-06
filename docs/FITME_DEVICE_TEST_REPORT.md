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
| Walk 20 min and 30 min with the screen locked (GPS keeps recording, live notification) | Android phone | AWAITING HARDWARE VERIFICATION | - | Browser test with a fake clock passes (`qc-walks.cjs`); a locked phone needs the real foreground service |
| Close the app during a walk and open it again: the walk comes back | Android phone | AWAITING HARDWARE VERIFICATION | - | Browser test passes after the 2.11.0 fix (saves every 10 s) |
| Medicine reminder rings at the set time | Android phone | AWAITING HARDWARE VERIFICATION | - | |
| Notification permission asked with FitMe's explanation first (Android 13+) | Android phone | AWAITING HARDWARE VERIFICATION | - | Browser version passes (`care.cjs`) |
| Guest stays signed in after the app is closed and the phone restarted | Android phone | AWAITING HARDWARE VERIFICATION | - | Browser version passes (`guest-auth.cjs`) |
| Food photo with the camera and from the gallery | Android phone | BLOCKED | - | The AI runs in Cloud Functions, which need billing; the honest error is checked in `qc-scan.cjs` |

## Phone checklist for the owner (about 1 hour)

You need: an Android phone, the FitMe APK (Download page or the link in the release report), and a watch if you have
one. Write what you see in the table above, with the date, the phone model and the Android version.

1. **Install and open.** Install the APK. Open FitMe. Tap **Get started**. You should not see a Google button.
2. **Guest stays.** Finish or skip the profile. Close the app fully (swipe it away). Restart the phone. Open FitMe:
   you should be on Home, not on the welcome screen.
3. **Notifications.** Go to Health → Medicines. Add a medicine with a reminder 3 minutes from now. FitMe should
   explain why it needs notifications **before** Android asks. Allow it. Lock the phone. The reminder should ring.
4. **Walk with the screen locked.** Go to Workouts → GPS walk. Tap **Start**. Lock the phone and walk for 20
   minutes. Unlock: the time should be about 20 minutes and the map should show your route. Tap **Finish**.
5. **Pause.** Start another walk. After 5 minutes tap **Pause**, wait 5 minutes, tap **Resume**, walk 5 more
   minutes. The time should be about 10 minutes, not 15.
6. **Close in the middle.** Start a walk, walk 5 minutes, then swipe the app away. Open it again and go to the GPS
   walk: it should say the walk was recovered. Tap **Resume**, then **Finish**.
7. **30 minute walk.** Walk 30 minutes with the screen locked, then finish. Check Workouts → history: one walk of
   about 30 minutes, labelled "Estimated" for calories.
8. **Steps and watch.** Settings → Connected devices → connect Health Connect. Allow all. Walk about 500 steps. Tap
   **Sync now**. Health → Steps should match the watch or Google Fit / Samsung Health total for today. Sync again:
   the number must not double.
9. **Heart rate.** If your watch measures heart rate, Health → Heart should show values with a time and the source.
10. **Blood sugar.** Health → Glucose → add a reading by hand. It shows "Manual entry". Add a very low test value
    (for example 50 mg/dL): FitMe must show the urgent-care message. Delete the test reading afterwards.
11. **Food photo.** Food → Add → Scan food. Take a photo of a plate and also pick one from the gallery. Today this
    shows "could not be analysed" until billing is on. After billing is on, the items must appear for you to check
    before anything is saved.
12. **Language.** Settings → Language → pick Telugu, then Kannada, then English. Text must not be cut off.
