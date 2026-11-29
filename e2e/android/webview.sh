# Android System WebView version on the connected emulator (sourced by smoke.sh and features21.sh).
webview_version() { adb shell dumpsys webviewupdate | grep -m1 'Current WebView package' | sed -E 's/.*, ([0-9.]+)\).*/\1/' | tr -d '\r'; }
old_webview() { local v; v=$(webview_version); [ -n "$v" ] && [ "${v%%.*}" -lt 111 ]; }
