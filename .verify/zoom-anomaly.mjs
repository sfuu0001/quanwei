// 放大异常带，确认按钮是否被挤成竖排
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 3 });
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

// 找到异常带（aside）的容器
const box = await frame.evaluate(() => {
  const aside = [...document.querySelectorAll('aside')].find((a) => (a.textContent || '').includes('异常带'));
  if (!aside) return null;
  const r = aside.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
console.log('ANOMALY_BOX=' + JSON.stringify(box));

// 量按钮宽度与文字是否换行
const btnMetrics = await frame.evaluate(() => {
  const out = [];
  for (const b of document.querySelectorAll('button')) {
    const t = (b.innerText || '').trim();
    if (!/知道了|关闭|明细|知道了|已处理/.test(t)) continue;
    const r = b.getBoundingClientRect();
    if (r.width === 0) continue;
    out.push({ t: t.replace(/\n/g, '\\n'), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), ws: getComputedStyle(b).whiteSpace });
  }
  return out.slice(0, 20);
});
console.log('BTNS=' + JSON.stringify(btnMetrics, null, 1));

if (box) {
  // iframe 内的坐标是相对 iframe 视口的，截图 clip 用的是主页面坐标 → 加上 iframe 偏移
  const off = await page.evaluate(() => {
    const f = document.querySelector('iframe');
    if (!f) return { x: 0, y: 0 };
    const r = f.getBoundingClientRect();
    return { x: r.x, y: r.y };
  });
  await page.screenshot({
    path: '.verify/anomaly-zoom.png',
    clip: {
      x: off.x + box.x,
      y: off.y + box.y,
      width: Math.min(box.w, 380),
      height: Math.min(box.h, 460),
    },
  });
}
await browser.close();
