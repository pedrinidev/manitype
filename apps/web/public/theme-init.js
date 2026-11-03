// Aplica tema, acento e idioma guardados antes del primer pintado.
(function () {
  try {
    var prefs = JSON.parse(localStorage.getItem('mt.prefs.v1') || '{}');
    var root = document.documentElement;
    var theme = prefs.theme || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'paper' : 'midnight');
    root.setAttribute('data-theme', theme);
    if (/^#[0-9a-f]{6}$/i.test(prefs.accentColor || '')) {
      // Mismo cálculo que readableOn() en store.ts: texto negro o blanco sobre el acento.
      var c = [1, 3, 5].map(function (i) {
        var v = parseInt(prefs.accentColor.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      var l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      root.style.setProperty('--accent', prefs.accentColor);
      root.style.setProperty('--accent-contrast', (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? '#111111' : '#ffffff');
    }
    if (prefs.uiLanguage) root.setAttribute('lang', prefs.uiLanguage);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'midnight');
  }
})();
