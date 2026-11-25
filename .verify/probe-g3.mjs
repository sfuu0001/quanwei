import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
import fs from 'fs';
const b = await chromium.launch({ executablePath: 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe', headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto('http://localhost:3000/?role=merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
await ctx.addInitScript(() => {
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify({ isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001', name: '演示店长', role: 'manager', roleTitle: '店长', permissions: ['orders:view','tables:view','report:view'], loginAt: Date.now() }));
  localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('operations_deck'));
  localStorage.removeItem('obsidian_ops_layout_v1');
  localStorage.removeItem('obsidian_ops_close_v1');
  const pads = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const mk = (no, min, st, amt, extra) => { const d = new Date(now.getTime() - min * 60000); return { id: no, orderNo: no, status: st, channelType: 'dine_in', channel: 'dine_in', totalAmount: amt, createdTime: `${pads(d.getHours())}:${pads(d.getMinutes())}:${pads(d.getSeconds())}`, updatedAt: d.toISOString(), items: [], ...extra }; };
  localStorage.setItem('obsidian_truck_orders', JSON.stringify([
    mk('R1', 30, 'refund_pending', 132, { refundReason: '配送超时' }),
    mk('P1', 20, 'pending', 88),
    mk('C1', 45, 'cooking', 150)
  ]));
});
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.body.innerText.includes('异常带'), { timeout: 45000 });
await p.waitForTimeout(3500);

const before = await p.evaluate(() => {
  const aside = [...document.querySelectorAll('aside')].find((a) => a.innerText.includes('异常带'));
  return { band: aside?.innerText.replace(/\n+/g, ' | ').slice(0, 260), closes: document.querySelectorAll('select[aria-label^="关闭"]').length };
});

// 关闭"退款待审"
const sel = p.locator('select[aria-label="关闭 退款待审 并记录原因"]');
const hasSel = await sel.count();
if (hasSel) await sel.first().selectOption('handled');
await p.waitForTimeout(1200);

const after = await p.evaluate(() => {
  const aside = [...document.querySelectorAll('aside')].find((a) => a.innerText.includes('异常带'));
  return {
    band: aside?.innerText.replace(/\n+/g, ' | ').slice(0, 260),
    stored: localStorage.getItem('obsidian_ops_close_v1'),
    stillRefund: (aside?.innerText || '').includes('退款待审')
  };
});
const cdp = await ctx.newCDPSession(p);
const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 1030, y: 120, width: 410, height: 420, scale: 2 } });
fs.writeFileSync('.verify/g3-band.png', Buffer.from(shot.data, 'base64'));
console.log(JSON.stringify({ before, hasSel, after }, null, 2));
await b.close();
