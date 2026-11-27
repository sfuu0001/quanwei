import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load' });
await p.waitForTimeout(1800);
await p.locator('#portion-track').scrollIntoViewIfNeeded();
await p.waitForTimeout(400);
const info = await p.evaluate(() =>
  [...document.querySelectorAll('.obs-portion')].map((c) => ({
    label: c.getAttribute('data-label'),
    img: c.querySelector('img')?.getAttribute('src'),
    loaded: (() => { const i = c.querySelector('img'); return i && i.complete && i.naturalWidth > 0; })(),
  })));
console.log(JSON.stringify(info, null, 1));
await p.locator('#portion-track').screenshot({ path: '.verify/variant-images.png' });
await b.close();
