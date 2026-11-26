import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
import fs from 'fs';
const b = await chromium.launch({ executablePath: 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe', headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
await p.goto('http://localhost:3000/ops-preview.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
// 轮询 iframe 里的运营台标题
let ok = false;
for (let i = 0; i < 45; i++) {
  ok = await p.evaluate(() => {
    const f = document.querySelector('#frame');
    try {
      const d = f && f.contentDocument;
      return !!d && d.querySelectorAll('.ops-card').length >= 6 && d.body.innerText.includes('今日营收');
    } catch { return false; }
  });
  if (ok) break;
  await p.waitForTimeout(1000);
}
await p.waitForTimeout(5000); // 等数字滚动 + 卡片入场动画走完
const cdp = await ctx.newCDPSession(p);
const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('.verify/preview-final.png', Buffer.from(shot.data, 'base64'));
const info = await p.evaluate(() => {
  const f = document.querySelector('#frame');
  const d = f && f.contentDocument;
  const t = d ? d.body.innerText : '';
  const grab = (kw) => { const i = t.indexOf(kw); return i >= 0 ? t.slice(i, i + 70).replace(/\n+/g, ' ') : null; };
  return { ready: t.includes('今日营收'), revenue: grab('今日营收'), curve: grab('营收曲线'), refund: grab('退款与取消'), cards: d ? d.querySelectorAll('.ops-card').length : 0 };
});
console.log(JSON.stringify({ ok, info }, null, 2));
await b.close();
