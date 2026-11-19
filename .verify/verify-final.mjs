import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const TARGET = process.argv[2] || 'http://127.0.0.1:4174/';
const BPS = Number(process.env.KBPS || 0) * 1024;

const INIT = `
  window.__cls = 0;
  window.__shifts = [];
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        if (!e.hadRecentInput) {
          window.__cls += e.value;
          window.__shifts.push({ v: +e.value.toFixed(4), t: Math.round(e.startTime) });
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch (e) {}
`;

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();
await page.addInitScript(INIT);
if (BPS > 0) {
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: BPS, uploadThroughput: BPS });
}

const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));

const t0 = Date.now();
await page.goto(TARGET, { waitUntil: 'load', timeout: 240000 });
const loadMs = Date.now() - t0;
await page.waitForFunction(() => document.querySelectorAll('#root nav, #root header, #root button, #root img').length > 3, { timeout: 240000 }).catch(() => {});
await page.waitForTimeout(3000);

const r = await page.evaluate(() => {
  const paint = (n) => { const p = performance.getEntriesByType('paint').find((x) => x.name === n); return p ? Math.round(p.startTime) : null; };
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const lcp = (() => { const e = performance.getEntriesByType('largest-contentful-paint'); return e.length ? Math.round(e[e.length - 1].startTime) : null; })();
  return {
    fp: paint('first-paint'),
    fcp: paint('first-contentful-paint'),
    lcp,
    cls: +window.__cls.toFixed(4),
    biggestShift: window.__shifts.sort((a, b) => b.v - a.v).slice(0, 3),
    skeletonGone: !document.getElementById('ur-boot-skeleton'),
    rootKids: document.querySelectorAll('#root *').length,
    ttfb: Math.round(nav.responseStart || 0),
    domReady: Math.round(nav.domContentLoadedEventEnd || 0),
  };
});

console.log('=== 正常加载验证（' + TARGET + (BPS ? ' · 限速 ' + BPS / 1024 + 'KB/s' : ' · 无限速') + '）===');
console.log('TTFB            : ' + r.ttfb + ' ms');
console.log('FCP             : ' + r.fcp + ' ms');
console.log('LCP             : ' + r.lcp + ' ms');
console.log('load 事件       : ' + loadMs + ' ms');
console.log('DOMContentLoaded: ' + r.domReady + ' ms');
console.log('CLS             : ' + r.cls + (r.cls < 0.1 ? '  (良好 <0.1)' : '  (需优化)'));
console.log('最大 3 次位移   : ' + JSON.stringify(r.biggestShift));
console.log('骨架已移除      : ' + r.skeletonGone);
console.log('#root 节点数    : ' + r.rootKids);
console.log('pageerror       : ' + errs.length);
errs.slice(0, 4).forEach((e) => console.log('   ' + e));

await page.screenshot({ path: '.verify/final-firstscreen.png' });
await browser.close();
