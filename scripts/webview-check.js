/*
 * Runs before the app bundle in the Android app (plain ES5, no modules, so it runs in any WebView).
 * FitMe needs Android System WebView (Chrome) 111 or newer (modern CSS and JavaScript). On an older WebView the app
 * cannot start, so this shows an explanation and a Google Play button instead of a broken screen, in the phone's
 * language. Strings come from the "webview" section of src/locales/<lang>.json (inserted at build time as STRINGS).
 * Does nothing on the website or in browsers.
 */
(function () {
  var MIN = 111;
  var STRINGS = __STRINGS__;
  var cap = window.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return;
  var m = /Chrome\/(\d+)/.exec(navigator.userAgent || '');
  if (!m || parseInt(m[1], 10) >= MIN) return;
  window.__FITME_OLD_WEBVIEW__ = true;
  var lang = String(navigator.language || 'en').slice(0, 2).toLowerCase();
  var s = STRINGS[lang] || STRINGS.en;
  var root = document.getElementById('root');
  if (!root) return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  var box = document.createElement('div');
  box.className = 'boot';
  box.setAttribute('role', 'alert');
  var img = document.createElement('img');
  img.src = '/favicon.svg'; img.alt = ''; img.width = 72; img.height = 72;
  var title = document.createElement('b');
  title.textContent = s.title;
  title.style.fontSize = '24px';
  var body = document.createElement('p');
  body.textContent = s.body;
  var a = document.createElement('a');
  a.href = 'https://play.google.com/store/apps/details?id=com.google.android.webview';
  a.textContent = s.button;
  a.style.cssText = 'display:inline-block;padding:14px 24px;border-radius:999px;background:#168247;color:#fff;font-weight:600;font-size:16px;text-decoration:none;min-height:48px;box-sizing:border-box';
  box.appendChild(img); box.appendChild(title); box.appendChild(body); box.appendChild(a);
  root.innerHTML = '';
  root.appendChild(box);
})();
