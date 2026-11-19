import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://8.218.78.55/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(2500);

const result = await page.evaluate(async () => {
  const imgs = [...document.querySelectorAll('img')];
  const rows = await Promise.all(imgs.map(async (img) => {
    const src = img.currentSrc || img.src;
    try {
      const r = await fetch(src, { cache: 'no-store' });
      const b = await r.blob();
      return { src: src.split('/').pop(), status: r.status, bytes: b.size, natural: img.naturalWidth };
    } catch (e) {
      return { src: src.split('/').pop(), status: 'ERR', bytes: -1, natural: img.naturalWidth };
    }
  }));
  return { total: imgs.length, rows };
});

console.log('IMG total =', result.total);
let zeroBytes = 0;
for (const r of result.rows) {
  const bad = r.status !== 200 || r.bytes === 0;
  if (bad) zeroBytes++;
  if (bad || result.total <= 12) console.log((bad ? ' [BAD] ' : ' [ok]  ') + r.src + ' http=' + r.status + ' bytes=' + r.bytes + ' natural=' + r.natural);
}
console.log('=== ZERO/BAD IMAGES ===', zeroBytes, '/', result.total);
await browser.close();
