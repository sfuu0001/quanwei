import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 160)); });
await page.goto('https://urbradar.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
for (const t of [2000, 4000, 7000, 10000]) {
  await sleep(t === 2000 ? 2000 : 2000 + (t - 2000) * 0);
  const info = await page.evaluate(() => ({
    len: document.body.innerText.replace(/\s/g, '').length,
    head: document.body.innerText.replace(/\n+/g, ' | ').slice(0, 120),
  }));
  console.log(`t≈${t}ms len=${info.len} text=${JSON.stringify(info.head)}`);
}
await page.screenshot({ path: '.verify/prod-home.png' });
console.log('ERRS=' + JSON.stringify(errs.slice(0, 4)));
await browser.close();
