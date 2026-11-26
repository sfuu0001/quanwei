import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 3 });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/ops-preview.html', { waitUntil: 'domcontentloaded' });
let frame = null;
for (let i = 0; i < 70; i++) { await sleep(1000); frame = page.frames().find(f => f !== page.mainFrame()); if (!frame) continue; const n = await frame.locator('.ops-card').count().catch(() => 0); if (n >= 6) break; }
await sleep(4000);

const m = await frame.evaluate(() => {
  const card = [...document.querySelectorAll('.ops-card')].find(x => (x.textContent || '').includes('三端对比'));
  if (!card) return null;
  const cb = card.getBoundingClientRect();
  const chips = [...card.querySelectorAll('span')].filter(s => /^\d\.\s/.test((s.textContent || '').trim()));
  const last = chips[chips.length - 1];
  const lb = last ? last.getBoundingClientRect() : null;
  return {
    card: { y: Math.round(cb.y), bottom: Math.round(cb.bottom), h: Math.round(cb.height) },
    chips: chips.map(c => (c.textContent || '').trim()),
    chipBottom: lb ? Math.round(lb.bottom) : null,
    overflow: lb ? Math.round(lb.bottom - cb.bottom) : null,
    scrollOver: Math.round(card.scrollHeight - card.clientHeight),
  };
});
console.log(JSON.stringify(m, null, 1));

const box = await frame.evaluate(() => {
  const card = [...document.querySelectorAll('.ops-card')].find(x => (x.textContent || '').includes('三端对比'));
  const r = card.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const off = await page.evaluate(() => { const f = document.querySelector('iframe'); const r = f.getBoundingClientRect(); return { x: r.x, y: r.y }; });
await page.screenshot({ path: '.verify/channel-zoom.png', clip: { x: off.x + box.x, y: off.y + box.y, width: box.w, height: box.h } });
await browser.close();
