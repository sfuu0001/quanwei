// 滚到「退款与取消 / 事件流」：从卡片向上找可滚动祖先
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

const res = await frame.evaluate(() => {
  const card = [...document.querySelectorAll('.ops-card')].find(x => (x.textContent || '').includes('事件流'));
  if (!card) return { ok: false, why: 'no card' };
  let el = card.parentElement;
  while (el && el !== document.body) {
    const cs = getComputedStyle(el);
    if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 20) {
      el.scrollTop = el.scrollHeight;
      const r = el.getBoundingClientRect();
      return { ok: true, w: Math.round(r.width), sh: el.scrollHeight, ch: el.clientHeight, top: el.scrollTop };
    }
    el = el.parentElement;
  }
  return { ok: false, why: 'no scroll ancestor' };
});
console.log(JSON.stringify(res));
await sleep(1200);
await page.screenshot({ path: '.verify/final-1600-bottom.png', fullPage: false });
await browser.close();
