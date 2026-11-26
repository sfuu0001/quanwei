// 双宽度终检：1600 / 1440，输出整屏图 + 关键卡文本 + 是否有控件被浮标遮挡
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: EXE, headless: true });

for (const [w, h] of [[1600, 1000], [1440, 900]]) {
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
  await sleep(4000);

  const report = await frame.evaluate(() => {
    const pick = (needle) => {
      const c = [...document.querySelectorAll('.ops-card')].find((x) => (x.textContent || '').includes(needle));
      return c ? c.innerText.replace(/\n+/g, ' | ') : '(缺卡: ' + needle + ')';
    };
    // 浮标是否盖住任何可交互控件
    const tab = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('客食端预览'));
    let overlap = [];
    if (tab) {
      const t = tab.getBoundingClientRect();
      for (const el of document.querySelectorAll('button, select, a')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        const hit = !(r.right < t.left || r.left > t.right || r.bottom < t.top || r.top > t.bottom);
        if (hit && el !== tab) overlap.push({ tag: el.tagName, txt: (el.innerText || '').trim().slice(0, 20) });
      }
    }
    return {
      tab: tab ? { x: Math.round(tab.getBoundingClientRect().x), y: Math.round(tab.getBoundingClientRect().y) } : null,
      overlap: overlap.slice(0, 8),
      revenue: pick('今日营收'),
      pay: pick('支付方式'),
      refund: pick('退款与取消'),
      channel: pick('三端对比'),
    };
  });

  console.log(`\n=== ${w}x${h} ===`);
  console.log('TAB=' + JSON.stringify(report.tab) + ' OVERLAP=' + JSON.stringify(report.overlap));
  console.log('REVENUE  ' + report.revenue);
  console.log('PAY      ' + report.pay);
  console.log('REFUND   ' + report.refund);
  console.log('CHANNEL  ' + report.channel);

  await page.screenshot({ path: `.verify/final-${w}.png`, fullPage: false });
  await ctx.close();
}

await browser.close();
