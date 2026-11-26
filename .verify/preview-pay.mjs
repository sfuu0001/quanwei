// 复核支付方式卡：注入 4 种渠道的订单，验证不再只出现「未标记」
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const URL = 'http://127.0.0.1:3000/ops-preview.html';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();

await page.goto(URL, { waitUntil: 'domcontentloaded' });

// 等 iframe 内运营台渲染出卡片
let cards = 0;
for (let i = 0; i < 60; i++) {
  await sleep(1000);
  try {
    const frame = page.frames().find((f) => f !== page.mainFrame());
    if (!frame) continue;
    cards = await frame.locator('.ops-card').count();
    if (cards >= 6) break;
  } catch { /* iframe 重载中 */ }
}
await sleep(4000);

const frame = page.frames().find((f) => f !== page.mainFrame());
const body = await frame.evaluate(() => document.body.innerText);

// 抓「支付方式 · 今日」卡片内的文本
const payText = await frame.evaluate(() => {
  const cards = [...document.querySelectorAll('.ops-card')];
  const hit = cards.find((c) => (c.textContent || '').includes('支付方式'));
  return hit ? hit.innerText.replace(/\n+/g, ' | ') : '(未找到支付卡)';
});

console.log('cards=' + cards);
console.log('PAY_CARD >>> ' + payText);
console.log('HAS_UNKNOWN_ONLY=' + (/未标记/.test(payText) && !/微信/.test(payText)));

await page.screenshot({ path: '.verify/preview-pay-full.png', fullPage: false });
await browser.close();
