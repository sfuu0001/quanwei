// 量 10 张卡片的实际位置 + 内部滚动容器
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/ops-preview.html', { waitUntil: 'domcontentloaded' });
let frame = null;
for (let i = 0; i < 70; i++) {
  await sleep(1000);
  frame = page.frames().find((f) => f !== page.mainFrame());
  if (!frame) continue;
  const n = await frame.locator('.ops-card').count().catch(() => 0);
  if (n >= 6) break;
}
await sleep(4000);

const out = await frame.evaluate(() => {
  const cards = [...document.querySelectorAll('.ops-card')].map((c) => {
    const t = (c.querySelector('.ops-card-title') || {}).textContent || '?';
    const r = c.getBoundingClientRect();
    return { t, y: Math.round(r.y), h: Math.round(r.height), bottom: Math.round(r.bottom) };
  });
  // 找可滚动祖先
  const scrollers = [];
  for (const el of document.querySelectorAll('div, main, section')) {
    const cs = getComputedStyle(el);
    if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 4) {
      const r = el.getBoundingClientRect();
      scrollers.push({ cls: (el.className || '').toString().slice(0, 70), sh: el.scrollHeight, ch: el.clientHeight, y: Math.round(r.y), h: Math.round(r.height) });
    }
  }
  return { vh: window.innerHeight, docH: document.documentElement.scrollHeight, cards, scrollers: scrollers.slice(0, 6) };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
