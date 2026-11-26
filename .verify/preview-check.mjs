import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
import fs from 'fs';
const b = await chromium.launch({ executablePath: 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe', headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 940 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.goto('http://localhost:3000/ops-preview.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
// 等 iframe 里出现今日营收
for (let i = 0; i < 30; i++) {
  const ok = await p.evaluate(() => {
    const f = document.querySelector('#frame');
    try { return !!f && !!f.contentDocument && f.contentDocument.body.innerText.includes('今日营收'); } catch { return false; }
  });
  if (ok) break;
  await p.waitForTimeout(1000);
}
await p.waitForTimeout(5000);
const info = await p.evaluate(() => {
  const f = document.querySelector('#frame');
  const d = f && f.contentDocument;
  if (!d) return { err: 'no iframe doc' };
  const t = d.body.innerText;
  return {
    revenue: /今日营收[\s\S]{0,40}/.exec(t)?.[0].replace(/\n/g, ' '),
    hasCurve: t.includes('营收曲线'),
    hasRefund: t.includes('退款与取消'),
    dot: document.getElementById('dot')?.className,
    orders: JSON.parse(localStorage.getItem('obsidian_truck_orders') || '[]').length,
    tables: JSON.parse(localStorage.getItem('obsidian_dining_tables') || '[]').length
  };
});
const cdp = await ctx.newCDPSession(p);
const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('.verify/preview-shot.png', Buffer.from(shot.data, 'base64'));
console.log(JSON.stringify({ info, errs: errs.slice(0, 3) }, null, 2));
await b.close();
