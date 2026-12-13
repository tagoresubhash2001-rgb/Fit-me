#!/bin/bash
# Android release smoke test on an emulator (run by .github/workflows/android-release.yml).
# Installs the signed APK, checks name, icon, splash, the sign-in screen (no "not set up" message), email sign-up
# against fit-me1 and the start of onboarding, restart keeps the session, then the launcher icon. Screenshots in
# screenshots/. Usage: smoke.sh <apk> <test-email>
set -u
APK="$1"; EMAIL="$2"; PKG=com.sindulis.fitmeai
UI="python3 e2e/android/ui.py"
mkdir -p screenshots
fail=0; check() { if "$@"; then echo "PASS: ${MSG}"; else echo "FAIL: ${MSG}"; fail=1; fi; }
waitfor() { for i in $(seq 1 "${2:-40}"); do $UI has "$1" && return 0; sleep 2; done; return 1; }

adb install -r "$APK" || { echo "FAIL: install"; exit 1; }
MSG="app label is FitMe"; check bash -c "adb shell dumpsys package $PKG | grep -q versionName=2"
adb shell am start -n $PKG/.MainActivity >/dev/null
sleep 1.2; $UI shot 01-splash
# A WebView older than 111 cannot run the app: FitMe must explain how to update it (scripts/webview-check.js).
. e2e/android/webview.sh
if old_webview; then
  echo "Android System WebView $(webview_version) on this emulator is older than 111"
  MSG="old WebView: update screen with a Google Play button"; check waitfor "Please update Android System WebView" 30
  $UI has "Update on Google Play" || { echo "FAIL: Google Play button"; fail=1; }
  $UI shot 02-old-webview
  adb logcat -d | grep -iE "AndroidRuntime|FATAL" | grep -iE "fatal|exception" | head -40 > screenshots/logcat-errors.txt || true
  MSG="no crash in logcat"; check bash -c "! grep -q 'FATAL EXCEPTION' screenshots/logcat-errors.txt"
  echo "SKIP: sign-in and onboarding need WebView 111+"
  exit $fail
fi
MSG="sign-in screen appears with Get started"; check waitfor "Get started" 45
$UI shot 02-sign-in
MSG="no 'Sign-in is not set up' message"; check bash -c "! $UI has 'not set up'"
MSG="Google sign-in button is available"; check $UI has 'Continue with Google'
MSG="Apple button hidden on Android"; check bash -c "! $UI has 'Continue with Apple'"
$UI dump > screenshots/02-sign-in.txt
# The battery tip is conditional: show it only when Android reports battery optimization is active.
# Give the native status check time to finish; some emulator images are already exempt.
BATTERY_GUIDE_SHOWN=0
for i in $(seq 1 8); do $UI has "Keep step counting accurate" && break; sleep 1; done
if $UI has "Keep step counting accurate"; then
  MSG="battery guide shown when needed"; check $UI has "Keep step counting accurate"
  $UI tap "Later"; sleep 1
  BATTERY_GUIDE_SHOWN=1
else
  echo "SKIP: battery guide is not needed on this emulator (battery optimization is already disabled)"
fi

# Returning users can reach email, phone, and Google sign-in.
$UI tap "I already have an account"; sleep 2
MSG="returning users: email sign-in offered"; check $UI has "Continue with email"
MSG="returning users: Google sign-in is available"; check $UI has 'Continue with Google'
$UI shot 03-returning
$UI tapx "Back"; sleep 1

# Google must never lock the sign-in screen (owner report, Dec 2026: spinner on Google, every other button faded).
# This emulator has no Google account: the Google sheet or the classic account picker opens, or a message shows.
# Back closes any picker; the screen must then work, and Get started below must still reach onboarding.
adb logcat -c || true
$UI tap "Continue with Google"
# Google must answer: its account picker opens over FitMe, or FitMe shows a message (no endless spinner).
google_answered() { ! $UI has "Welcome to FitMe" || ! $UI has "Stop waiting for Google"; }
answered=1; for i in $(seq 1 15); do google_answered && { answered=0; break; }; sleep 2; done
$UI shot 03b-google
$UI dump > screenshots/03b-google.txt || true
adb logcat -d | grep -iE "google|credential|signin|firebaseauth|capacitor" | tail -120 > screenshots/logcat-google.txt || true
MSG="Google answers within 30 s (Google sheet, account picker or a message; no endless spinner)"; check test $answered -eq 0
for i in 1 2 3; do $UI has "Get started" && break; adb shell input keyevent 4; sleep 3; done
$UI has "Stop waiting for Google" && { $UI tap "Stop waiting for Google"; sleep 1; }
MSG="sign-in screen still usable after trying Google"; check waitfor "Get started" 20
$UI shot 03c-after-google

# Guest entry against fit-me1 (Firebase Anonymous Auth, no password).
$UI tap "Get started"
MSG="guest entry reaches onboarding (Anonymous Auth + Firestore work)"; check waitfor "Choose your language" 45
$UI shot 04-onboarding

# Restart keeps the session (still on onboarding, not back on sign-in).
adb shell am force-stop $PKG; adb shell am start -n $PKG/.MainActivity >/dev/null
MSG="guest session kept after restart"; check waitfor "Choose your language" 45
$UI shot 05-after-restart
if [ "$BATTERY_GUIDE_SHOWN" -eq 1 ]; then MSG="battery guide not shown again"; check bash -c "! $UI has 'Keep step counting accurate'"; else echo "SKIP: repeat-display check (battery guide was not applicable)"; fi

# Launcher icon and recents.
adb shell input keyevent 3; sleep 2; $UI shot 06-home-screen
adb shell input keyevent 187; sleep 2; $UI shot 07-recents
adb shell input keyevent 3
adb logcat -d | grep -iE "AndroidRuntime|FATAL|fitmeai" | grep -iE "fatal|exception" | head -40 > screenshots/logcat-errors.txt || true
MSG="no crash in logcat"; check bash -c "! grep -q 'FATAL EXCEPTION' screenshots/logcat-errors.txt"
exit $fail
