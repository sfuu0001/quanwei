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
  const mk = (no, min, st, amt, nm, q) => { const d = new Date(now.getTime() - min * 60000); return { id: no, orderNo: no, status: st, channelType: 'dine_in', channel: 'dine_in', totalAmount: amt, createdTime: `${pads(d.getHours())}:${pads(d.getMinutes())}:${pads(d.getSeconds())}`, updatedAt: d.toISOString(), items: [{ name: nm, quantity: q, price: 88, options: '' }] }; };
  localStorage.setItem('obsidian_truck_orders', JSON.stringify([
    mk('A1', 30, 'completed', 200, '黑松露墨汁手工玉棋', 4),
    mk('A2', 60, 'cooking', 150, '火山岩黑熔岩蛋糕', 3),
    mk('A3', 90, 'completed', 180, '炭烤和牛串', 2)
  ]));
});
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.body.innerText.includes('今日营收'), { timeout: 45000 });
await p.waitForTimeout(3000);
await p.evaluate(() => {
  const card = [...document.querySelectorAll('.ops-card')].find((el) => el.innerText.includes('三端对比'));
  card?.scrollIntoView({ block: 'center' });
});
await p.waitForTimeout(900);
const box = await p.evaluate(() => {
  const card = [...document.querySelectorAll('.ops-card')].find((el) => el.innerText.includes('三端对比'));
  if (!card) return null;
  const r = card.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width) + 1, height: Math.round(r.height) + 1 };
});
console.log('box', JSON.stringify(box));
if (box && box.y > 0 && box.y + box.height < 900) {
  const cdp = await ctx.newCDPSession(p);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 2 } });
  fs.writeFileSync('.verify/channel-card.png', Buffer.from(shot.data, 'base64'));
  console.log('saved', (fs.statSync('.verify/channel-card.png').size / 1024).toFixed(0) + 'KB');
}
await b.close();
