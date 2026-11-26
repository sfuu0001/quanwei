// 精确量浮标与「关闭」select 的重叠像素
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE, headless: true });

for (const [w, h] of [[1600, 1000], [1440, 900], [1366, 768]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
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
  await sleep(3500);

  const r = await frame.evaluate(() => {
    const tab = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('客食端预览'));
    if (!tab) return { noTab: true };
    const t = tab.getBoundingClientRect();
    const worst = [];
    for (const el of document.querySelectorAll('select, button')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || el === tab) continue;
      const ox = Math.min(b.right, t.right) - Math.max(b.left, t.left);
      const oy = Math.min(b.bottom, t.bottom) - Math.max(b.top, t.top);
      if (ox > 0.5 && oy > 0.5) {
        worst.push({ tag: el.tagName, txt: (el.innerText || '').trim().replace(/\n/g, '/').slice(0, 16), ox: Math.round(ox), oy: Math.round(oy) });
      }
    }
    return { tab: { x: Math.round(t.x), w: Math.round(t.width) }, worst };
  });
  console.log(`${w}x${h} -> ` + JSON.stringify(r));
  await ctx.close();
}
await browser.close();
