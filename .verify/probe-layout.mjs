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
  const pads = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const mk = (no, min, st, amt) => { const d = new Date(now.getTime() - min * 60000); return { id: no, orderNo: no, status: st, channelType: 'dine_in', channel: 'dine_in', totalAmount: amt, createdTime: `${pads(d.getHours())}:${pads(d.getMinutes())}:${pads(d.getSeconds())}`, updatedAt: d.toISOString(), items: [] }; };
  localStorage.setItem('obsidian_truck_orders', JSON.stringify([mk('A1', 30, 'completed', 200), mk('A2', 60, 'cooking', 150), mk('A3', 90, 'refunded', 80), mk('A4', 120, 'cancelled', 60)]));
});
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.body.innerText.includes('今日营收'), { timeout: 45000 });
await p.waitForTimeout(3000);
// 点布局按钮
const btn = p.locator('button[aria-label="自选显示的指标"]');
await btn.click();
await p.waitForTimeout(600);
const cdp = await ctx.newCDPSession(p);
const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('.verify/layout-popover.png', Buffer.from(shot.data, 'base64'));

// 关掉"营收曲线"，验证卡片消失 + 持久化
const before = await p.evaluate(() => document.body.innerText.includes('营收曲线 · 5 分钟'));
await p.locator('button[aria-label="自选显示的指标"]').click().catch(() => {});
await p.waitForTimeout(300);
const opt = p.locator('button[title="隐藏营收曲线"]');
const hasOpt = await opt.count();
if (hasOpt) await opt.first().click();
await p.waitForTimeout(800);
const after = await p.evaluate(() => ({
  visible: document.body.innerText.includes('营收曲线 · 5 分钟'),
  saved: localStorage.getItem('obsidian_ops_layout_v1')
}));
console.log(JSON.stringify({ before, hasOpt, after }, null, 2));
await b.close();
