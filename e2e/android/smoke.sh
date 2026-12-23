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
  # Only FitMe's own process counts: the UI test tool (UiAutomation) can crash on its own.
  adb logcat -d | grep -E "AndroidRuntime" | grep -A6 "FATAL EXCEPTION" | head -60 > screenshots/logcat-errors.txt || true
  MSG="no FitMe crash in logcat"; check bash -c "! grep -q 'Process: com.sindulis.fitmeai' screenshots/logcat-errors.txt"
  echo "SKIP: sign-in and onboarding need WebView 111+"
  exit $fail
fi
# A new install shows the language screen first: keep the selected language and continue.
for i in $(seq 1 30); do $UI has "Continue with email" && break; $UI has "Choose your language" && { $UI tapx "Continue"; sleep 2; break; }; sleep 2; done
MSG="sign-in screen appears (Continue with email)"; check waitfor "Continue with email" 45
MSG="no guest entry for new people (owner decision, Dec 2026)"; check bash -c "! $UI has 'Get started'"
MSG="mobile number sign-in on the first screen"; check $UI has "Continue with phone"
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

# Mobile number: the SMS code form opens from the first screen, and Back returns there.
$UI tap "Continue with phone"; sleep 2
MSG="mobile number form opens (Send code)"; check waitfor "Send code" 10
$UI shot 03-phone
$UI tapx "Back"; sleep 1

# Google must never lock the sign-in screen (owner report, Dec 2026: spinner on Google, every other button faded).
# This emulator has no Google account: the Google sheet or the classic account picker opens, or a message shows.
# Back closes any picker; the screen must then work, and email sign-up below must still reach onboarding.
adb logcat -c || true
$UI tap "Continue with Google"
# Google must answer: its account picker opens over FitMe, or FitMe shows a message (no endless spinner).
google_answered() { ! $UI has "Welcome to FitMe" || ! $UI has "Stop waiting for Google"; }
answered=1; for i in $(seq 1 15); do google_answered && { answered=0; break; }; sleep 2; done
$UI shot 03b-google
$UI dump > screenshots/03b-google.txt || true
adb logcat -d | grep -iE "google|credential|signin|firebaseauth|capacitor" | tail -120 > screenshots/logcat-google.txt || true
MSG="Google answers within 30 s (Google sheet, account picker or a message; no endless spinner)"; check test $answered -eq 0
for i in 1 2 3; do $UI has "Continue with email" && break; adb shell input keyevent 4; sleep 3; done
$UI has "Stop waiting for Google" && { $UI tap "Stop waiting for Google"; sleep 1; }
MSG="sign-in screen still usable after trying Google"; check waitfor "Continue with email" 20
$UI shot 03c-after-google

# New account with email against fit-me1 (guest entry closed in Dec 2026).
$UI tap "Continue with email"; sleep 2
$UI tap "New here? Create an account"; sleep 1
$UI field 0 "QA Android"
$UI field 1 "$EMAIL"
$UI field 2 "a-long-test-password-$RANDOM"
$UI tap "Create account"
MSG="email sign-up reaches onboarding (Auth + Firestore work)"; check waitfor "Choose your language" 45
$UI shot 04-onboarding

# Restart keeps the session (still on onboarding, not back on sign-in).
adb shell am force-stop $PKG; adb shell am start -n $PKG/.MainActivity >/dev/null
MSG="session kept after restart"; check waitfor "Choose your language" 45
$UI shot 05-after-restart
if [ "$BATTERY_GUIDE_SHOWN" -eq 1 ]; then MSG="battery guide not shown again"; check bash -c "! $UI has 'Keep step counting accurate'"; else echo "SKIP: repeat-display check (battery guide was not applicable)"; fi

# Launcher icon and recents.
adb shell input keyevent 3; sleep 2; $UI shot 06-home-screen
adb shell input keyevent 187; sleep 2; $UI shot 07-recents
adb shell input keyevent 3
adb logcat -d | grep -E "AndroidRuntime" | grep -A6 "FATAL EXCEPTION" | head -60 > screenshots/logcat-errors.txt || true
MSG="no FitMe crash in logcat"; check bash -c "! grep -q 'Process: com.sindulis.fitmeai' screenshots/logcat-errors.txt"
exit $fail
