(function () {
  try {
    var t = localStorage.getItem('fit_me_theme');
    var d = t === 'dark' || (t === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', !!d);
    document.documentElement.style.colorScheme = d ? 'dark' : 'light';
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', d ? '#000000' : '#1FA45B');
  } catch (e) {}
})();
