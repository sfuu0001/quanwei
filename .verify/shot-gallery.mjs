import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('requestfailed', (r) => errs.push('FAILED ' + r.url()));
await page.goto('file:///C:/Users/Public/wb-p0-ws/deliverables/ops-deck-skin-src/showcase/skin-gallery.html', { waitUntil: 'load' });
await page.waitForTimeout(1200);
console.log('ERRORS=' + JSON.stringify(errs));

// 校验皮肤类真的生效（不是白开）
const chk = await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const cs = (s, p) => { const e = q(s); return e ? getComputedStyle(e)[p] : null; };
  const r = (s) => { const e = q(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
  return {
    scopeBg: cs('.ops-deck-scope', 'backgroundColor'),
    brandVar: getComputedStyle(document.querySelector('.ops-deck-scope')).getPropertyValue('--gd-brand').trim(),
    cardBorder: cs('.ops-card', 'borderTopColor'),
    cardShadow: cs('.ops-card', 'boxShadow'),
    kpiFontSize: cs('.ops-kpi-value', 'fontSize'),
    severityDangerRadius: cs('.ops-sev--danger', 'borderRadius'),
    warnClip: cs('.ops-sev--warn', 'clipPath').slice(0, 30),
    emptySize: r('.ops-empty'),
    trackH: r('.ops-period-track'),
    heatCell: r('.ops-heat-cell'),
    rnCol: r('.rn-col'),
    anomalyBefore: getComputedStyle(document.querySelector('.ops-anomaly-danger'), '::before').backgroundColor,
    anim: cs('.ops-anomaly-danger', 'animationName'),
    docH: document.documentElement.scrollHeight,
  };
});
console.log(JSON.stringify(chk, null, 1));
await page.screenshot({ path: '.verify/gallery-full.png', fullPage: true });
await browser.close();
