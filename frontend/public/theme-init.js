// Runs before the app bundle (kept as a file, not inline, so the Content-Security-Policy
// can forbid inline scripts). Applies the saved theme and shows the boot splash in the workspace.
(function () {
  try {
    var isApp = location.pathname.indexOf('/app') === 0 || !!window.__LEXIS__;
    if (!isApp) return;
    var root = document.documentElement;
    root.classList.add('lx-boot');
    var pref = localStorage.getItem('lexis-theme') || (localStorage.getItem('dbpro-dark') === 'true' ? 'dark' : 'light');
    var dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) root.classList.add('dark');
  } catch (e) { /* storage blocked: default theme */ }
})();
