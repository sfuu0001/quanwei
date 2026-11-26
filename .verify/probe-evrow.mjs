import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/ops-preview.html', { waitUntil: 'domcontentloaded' });
let frame = null;
for (let i = 0; i < 70; i++) { await sleep(1000); frame = page.frames().find(f => f !== page.mainFrame()); if (!frame) continue; const n = await frame.locator('.ops-card').count().catch(() => 0); if (n >= 6) break; }
await sleep(4000);
const r = await frame.evaluate(() => {
  const card = [...document.querySelectorAll('.ops-card')].find(x => (x.textContent || '').includes('事件流'));
  const ul = card.querySelector('ul');
  const lis = [...ul.querySelectorAll('li')].slice(0, 6).map(li => Math.round(li.getBoundingClientRect().height));
  return { ulH: Math.round(ul.getBoundingClientRect().height), ulStyleH: ul.style.height, lis, vh: window.innerHeight };
});
console.log(JSON.stringify(r));
await browser.close();
