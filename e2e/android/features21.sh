#!/bin/bash
# FitMe 2.1 on an Android emulator (run by .github/workflows/android-release.yml after smoke.sh, API 34 and API 29).
# A test account and its onboarding profile are created through Firebase's public REST API (e2e/android/fb.py), then
# the app signs in through its own UI. Checks: Home, notification primer and permission, reminders scheduled on the
# device, a real water reminder firing and its "Add 250 ml" button saving water without opening the app, the live
# workout notification with Pause, reminders still scheduled after a reboot, no crash. Screenshots in screenshots/.
# Usage: features21.sh <apk> <test-email>
set -u
APK="$1"; EMAIL="$2"; PASS="Fitme-QA-$(date +%s)"; PKG=com.sindulis.fitmeai
UI="python3 e2e/android/ui.py"; FB="python3 e2e/android/fb.py"
API=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
mkdir -p screenshots
. e2e/android/webview.sh
if old_webview; then echo "SKIP: 2.1 feature checks need Android System WebView 111+ (this emulator has $(webview_version)); smoke.sh checked the update screen"; exit 0; fi
fail=0; check() { if "$@"; then echo "PASS: ${MSG}"; else echo "FAIL: ${MSG}"; fail=1; fi; }
waitfor() { for i in $(seq 1 "${2:-40}"); do $UI has "$1" && return 0; sleep 2; done; return 1; }
alarms() { adb shell dumpsys alarm | grep -c "$PKG" || true; }
shotp() { $UI shot "api${API}-$1"; }

adb install -r "$APK" >/dev/null || { echo "FAIL: install"; exit 1; }
$FB signup "$EMAIL" "$PASS" >/dev/null && $FB profile >/dev/null || { echo "FAIL: test account"; exit 1; }
adb shell pm clear $PKG >/dev/null
adb shell am start -n $PKG/.MainActivity >/dev/null
# A new install shows the language screen first: keep the selected language and continue.
for i in $(seq 1 30); do $UI has "Continue with email" && break; $UI has "Choose your language" && { $UI tapx "Continue"; sleep 2; break; }; sleep 2; done
waitfor "Continue with email" 45
$UI has "Later" && $UI tap "Later"
$UI tap "Continue with email"; sleep 2
$UI field 0 "$EMAIL"
$UI field 1 "$PASS"
$UI tap "Sign in"
MSG="signs in with email and opens Home (profile from Firestore)"; check waitfor "kcal left" 60
shotp 10-home

# Dismiss the one-time battery guide dialog on Home if Android reports battery optimization active, so cards below remain clickable.
for i in 1 2 3 4; do
  $UI has "Keep step counting accurate" && { $UI tap "Later"; sleep 1; break; }
  sleep 1
done

# Notification permission: Android 13+ asks after FitMe's explanation; older Android allows it already.
granted() { adb shell dumpsys package $PKG | grep -q 'android.permission.POST_NOTIFICATIONS: granted=true'; }
if [ "$API" -ge 33 ]; then
  MSG="reminder primer on Home"; check waitfor "Gentle reminders for your day" 20
  shotp 11-primer
  # Since 2.14.0 the primer sits below the calorie card: bring its button on screen before tapping it.
  $UI reach "Allow notifications"; shotp 11a-primer-in-view
  $UI tapx "Allow notifications"; sleep 2
  waitfor "Continue" 5 && { shotp 11b-explanation; $UI tapx "Continue"; }
  sleep 2; shotp 11c-system-prompt
  $UI tapx "Allow" -1; sleep 3
  MSG="notification permission granted through FitMe's explanation"; check granted
  # Keep going with the rest even if the prompt could not be answered (granted by adb, reported above).
  granted || adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
fi
for i in $(seq 1 15); do [ "$(alarms)" -gt 0 ] && break; sleep 2; done
MSG="reminders scheduled on the device"; check bash -c "[ \$(adb shell dumpsys alarm | grep -c $PKG) -gt 0 ]"
echo "alarms for FitMe: $(alarms)"

# A real reminder: water in 3 minutes (settings changed on the account; the app reschedules by itself).
$FB remind-soon
sleep 200
for i in $(seq 1 60); do adb shell dumpsys notification --noredact | grep -q "Time for water" && break; sleep 5; done
MSG="water reminder fired"; check bash -c "adb shell dumpsys notification --noredact | grep -q 'Time for water'"
adb shell input keyevent 3; sleep 1
adb shell cmd statusbar expand-notifications; sleep 2
shotp 12-water-reminder
before=$($FB count waterLogs)
$UI tap "Add 250 ml"; sleep 4
adb shell cmd statusbar collapse; sleep 1
MSG="Add 250 ml leaves FitMe in the background"; check bash -c "! adb shell dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity' | grep -q $PKG"
adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 6
after=$($FB count waterLogs)
MSG="water saved from the notification (before $before, after $after)"; check bash -c "[ $after -gt $before ]"

# Live workout notification with Pause.
$UI tap "Workouts"; sleep 3
# The tab and the button are both called "Start workout": the button is the last one.
$UI tapx "Start workout" -1; sleep 4
shotp 12b-workout-running
MSG="live workout notification shown"; check bash -c "adb shell dumpsys notification --noredact | grep -q 'channel=live'"
adb shell cmd statusbar expand-notifications; sleep 2
shotp 13-live-notification
# The shade's ticking timer keeps uiautomator from reading the screen, so "Pause" falls back to its place on the
# CI emulator profile (1080 x 2400, live notification first under Quick Settings, see 13-live-notification.png).
$UI tap "Pause" || { echo "Pause tapped by position (screen dump unavailable while the timer runs)"; adb shell input tap 228 966; }
sleep 2
adb shell cmd statusbar collapse; sleep 1
adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 4
MSG="Pause from the notification pauses the workout in the app"; check waitfor "Paused" 10
shotp 14-nova-bar-paused
$UI has "Discard" && $UI tap "Discard"

# Reminders survive a reboot (the plugin's boot receiver restores them).
n1=$(alarms)
adb reboot; adb wait-for-device
for i in $(seq 1 60); do [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ] && break; sleep 3; done
sleep 20
n2=$(alarms)
MSG="reminders still scheduled after reboot ($n1 before, $n2 after)"; check bash -c "[ $n2 -gt 0 ]"

adb logcat -d | grep -E "AndroidRuntime" | grep -A6 "FATAL EXCEPTION" | head -60 > screenshots/api${API}-logcat-errors.txt || true
MSG="no FitMe crash in logcat"; check bash -c "! grep -q 'Process: com.sindulis.fitmeai' screenshots/api${API}-logcat-errors.txt"
$FB delete >/dev/null || true
exit $fail
