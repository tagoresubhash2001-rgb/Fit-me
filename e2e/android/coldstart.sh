#!/bin/bash
# Cold start time of an APK on the emulator: median of 5 launches after force-stop ("TotalTime" from am start -W,
# time to the first frame). Writes screenshots/coldstart-<label>.txt. Usage: coldstart.sh <apk> <label>
set -u
APK="$1"; LABEL="$2"; PKG=com.sindulis.fitmeai
mkdir -p screenshots
[ -s "$APK" ] || { echo "no apk for $LABEL"; exit 1; }
adb uninstall $PKG >/dev/null 2>&1 || true
adb install "$APK" >/dev/null || exit 1
adb shell am start -W -n $PKG/.MainActivity >/dev/null; sleep 8; adb shell am force-stop $PKG
times=()
for i in 1 2 3 4 5; do
  sleep 3
  t=$(adb shell am start -W -n $PKG/.MainActivity | grep TotalTime | awk '{print $2}' | tr -d '\r')
  times+=("$t"); sleep 6; adb shell am force-stop $PKG
done
sorted=$(printf '%s\n' "${times[@]}" | sort -n | tr '\n' ' ')
median=$(printf '%s\n' "${times[@]}" | sort -n | sed -n 3p)
v=$(adb shell dumpsys package $PKG | grep -m1 versionName | tr -d ' \r')
echo "- Cold start $LABEL ($v): median ${median} ms (runs: ${sorted})" | tee "screenshots/coldstart-$LABEL.txt"
adb uninstall $PKG >/dev/null 2>&1 || true
