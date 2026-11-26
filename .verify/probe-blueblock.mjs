// 找出压在异常带右边缘的蓝色浮块
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/ops-preview.html', { waitUntil: 'domcontentloaded' });
let frame = null;
for (let i = 0; i < 60; i++) {
  await sleep(1000);
  frame = page.frames().find((f) => f !== page.mainFrame());
  if (!frame) continue;
  const n = await frame.locator('.ops-card').count().catch(() => 0);
  if (n >= 6) break;
}
await sleep(3500);

const out = await frame.evaluate(() => {
  const res = [];
  const vw = window.innerWidth;
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    // 只看靠近右边缘、且纵向落在异常带区间（y 200-500）的元素
    if (r.right > vw - 60 && r.y > 180 && r.y < 520 && r.width < 200) {
      const cs = getComputedStyle(el);
      res.push({
        tag: el.tagName,
        cls: (el.className || '').toString().slice(0, 90),
        txt: (el.textContent || '').trim().slice(0, 40),
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        pos: cs.position,
        z: cs.zIndex,
        bg: cs.backgroundColor,
      });
    }
  }
  return res.slice(0, 25);
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
