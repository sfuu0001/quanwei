import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
import fs from 'fs';
const b = await chromium.launch({ executablePath: 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe', headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto('http://localhost:3000/?role=merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
await ctx.addInitScript(() => {
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify({ isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001', name: '演示店长', role: 'manager', roleTitle: '店长', permissions: ['orders:view','tables:view','report:view'], loginAt: Date.now() }));
  localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('operations_deck'));
  localStorage.removeItem('obsidian_ops_layout_v1');
  const pads = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const t = (min) => { const d = new Date(now.getTime() - min * 60000); return { s: `${pads(d.getHours())}:${pads(d.getMinutes())}:${pads(d.getSeconds())}`, iso: d.toISOString() }; };
  const mk = (no, min, st, amt) => { const x = t(min); return { id: 'x' + no, orderNo: no, status: st, channelType: 'dine_in', channel: 'dine_in', totalAmount: amt, createdTime: x.s, updatedAt: x.iso, items: [] }; };
  const yt = (min) => { const d = new Date(now.getTime() - 86400000 - min * 60000); return { s: `${pads(d.getHours())}:${pads(d.getMinutes())}:${pads(d.getSeconds())}`, iso: d.toISOString() }; };
  const mky = (no, min, amt) => { const x = yt(min); return { id: 'y' + no, orderNo: no, status: 'completed', channelType: 'dine_in', channel: 'dine_in', totalAmount: amt, createdTime: x.s, updatedAt: x.iso, items: [] }; };
  const list = [];
  for (let i = 0; i < 24; i++) list.push(mk('T' + i, 20 + i * 15, i % 3 === 0 ? 'completed' : 'cooking', 60 + i * 12));
  for (let i = 0; i < 24; i++) list.push(mky('Y' + i, 20 + i * 15, 40 + i * 8));
  localStorage.setItem('obsidian_truck_orders', JSON.stringify(list));
});
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.body.innerText.includes('今日营收'), { timeout: 45000 });
await p.waitForTimeout(4000);
const box = await p.evaluate(() => {
  const c = [...document.querySelectorAll('.ops-card')].find((el) => el.innerText.includes('营收曲线'));
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
});
console.log('card box', JSON.stringify(box));
if (box) {
  const cdp = await ctx.newCDPSession(p);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 2 } });
  fs.writeFileSync('.verify/chart-crop.png', Buffer.from(shot.data, 'base64'));
  console.log('saved chart-crop.png', (fs.statSync('.verify/chart-crop.png').size / 1024).toFixed(0) + 'KB');
}
await b.close();
