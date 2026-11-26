import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const OUT = 'deliverables/ops-deck-skin-src/showcase/screenshots';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/ops-preview.html', { waitUntil: 'domcontentloaded' });
let frame = null;
for (let i = 0; i < 70; i++) { await sleep(1000); frame = page.frames().find(f => f !== page.mainFrame()); if (!frame) continue; const n = await frame.locator('.ops-card').count().catch(() => 0); if (n >= 6) break; }
await sleep(4000);

// 先确保在顶部，再取坐标
await frame.evaluate(() => { const c = [...document.querySelectorAll('.ops-card')].find(x => (x.textContent||'').includes('事件流')); let el = c && c.parentElement; while (el && el !== document.body) { const cs = getComputedStyle(el); if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 20) { el.scrollTop = 0; break; } el = el.parentElement; } });
await sleep(900);

const box = await frame.evaluate(() => {
  const a = [...document.querySelectorAll('aside')].find(x => (x.textContent||'').includes('异常带'));
  if (!a) return null;
  const r = a.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: Math.min(r.height, 430) };
});
const off = await page.evaluate(() => { const f = document.querySelector('iframe'); const r = f.getBoundingClientRect(); return { x: r.x, y: r.y }; });
console.log('BOX=' + JSON.stringify(box) + ' OFF=' + JSON.stringify(off));
await page.screenshot({ path: `${OUT}/anomaly-band.jpg`, type: 'jpeg', quality: 90, clip: { x: off.x + box.x, y: off.y + box.y, width: box.w, height: box.h } });
await browser.close();
