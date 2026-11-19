// Clean-service gate: asserts the app boots with zero console errors,
// mounts a real DOM tree, and reports measured layout per viewport.
// Result is written into document.title so --dump-dom can capture it textually.

const errors = [];
const warnings = [];

const origError = console.error;
console.error = (...a) => { errors.push(a.map(String).join(' ')); origError.apply(console, a); };
const origWarn = console.warn;
console.warn = (...a) => { warnings.push(a.map(String).join(' ')); origWarn.apply(console, a); };

window.addEventListener('error', (e) => errors.push('window.error: ' + (e.message || e.type)));
window.addEventListener('unhandledrejection', (e) => errors.push('unhandledrejection: ' + String(e.reason)));

window.addEventListener('load', () => {
  setTimeout(() => {
    const de = document.documentElement;
    const root = document.getElementById('root');
    const receipt = document.querySelector('#receipt-bento');
    const header = document.querySelector('header');

    const fonts = [...document.fonts].map((f) => `${f.family}:${f.status}`);
    const iconFontLoaded = document.fonts.check("24px 'Material Symbols Outlined'");

    const report = {
      mounted: !!root && root.children.length > 0,
      rootChildren: root ? root.children.length : 0,
      domNodes: document.querySelectorAll('*').length,
      viewport: `${de.clientWidth}x${de.clientHeight}`,
      docScrollWidth: de.scrollWidth,
      horizontalOverflowPx: de.scrollWidth - de.clientWidth,
      overflowingElements: [...document.querySelectorAll('*')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > de.clientWidth + 1;
      }).length,
      headerHeight: header ? Math.round(header.getBoundingClientRect().height) : null,
      receiptPresent: !!receipt,
      receiptWidth: receipt ? Math.round(receipt.getBoundingClientRect().width) : null,
      iconFontLoaded,
      fontFaces: fonts.length,
      consoleErrors: errors,
      consoleWarnings: warnings,
    };
    document.title = 'PROBE::' + JSON.stringify(report);
  }, 3000);
});
