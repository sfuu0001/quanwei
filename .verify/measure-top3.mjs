import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const b = await chromium.launch({ executablePath: 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe', headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto('http://localhost:3000/?role=merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
await ctx.addInitScript(() => {
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify({ isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001', name: '演示店长', role: 'manager', roleTitle: '店长', permissions: ['orders:view','tables:view','report:view'], loginAt: Date.now() }));
  localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('operations_deck'));
  localStorage.removeItem('obsidian_ops_layout_v1');
  const pads = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const mk = (no, min, st, amt) => { const d = new Date(now.getTime() - min * 60000); return { id: no, orderNo: no, status: st, channelType: 'dine_in', channel: 'dine_in', totalAmount: amt, createdTime: `${pads(d.getHours())}:${pads(d.getMinutes())}:${pads(d.getSeconds())}`, updatedAt: d.toISOString(), items: [{ name: '黑松露墨汁手工玉棋', quantity: 2, price: 88, options: '' }] }; };
  localStorage.setItem('obsidian_truck_orders', JSON.stringify([mk('A1', 30, 'completed', 200), mk('A2', 60, 'cooking', 150), mk('A3', 90, 'completed', 180)]));
});
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.body.innerText.includes('今日营收'), { timeout: 45000 });
await p.waitForTimeout(3000);
const r = await p.evaluate(() => {
  const card = [...document.querySelectorAll('.ops-card')].find((el) => el.innerText.includes('三端对比'));
  if (!card) return null;
  const inner = card.querySelector(':scope > div');
  const chips = [...card.querySelectorAll('div')].find((d) => d.innerText?.startsWith('TOP3'));
  const cs = getComputedStyle(card);
  const is = inner ? getComputedStyle(inner) : null;
  return {
    card: { h: card.getBoundingClientRect().height, cls: card.className, overflow: cs.overflow, display: cs.display, flexDir: cs.flexDirection },
    inner: inner ? { h: inner.getBoundingClientRect().height, cls: inner.className, h2: is.height, minH: is.minHeight, overflow: is.overflow } : null,
    chips: chips ? { top: Math.round(chips.getBoundingClientRect().top), bottom: Math.round(chips.getBoundingClientRect().bottom), h: Math.round(chips.getBoundingClientRect().height) } : null,
    cardBottom: Math.round(card.getBoundingClientRect().bottom),
    parent: card.parentElement ? { cls: card.parentElement.className.slice(0, 80), h: card.parentElement.getBoundingClientRect().height, display: getComputedStyle(card.parentElement).display, gridRows: getComputedStyle(card.parentElement).gridTemplateRows } : null
  };
});
console.log(JSON.stringify(r, null, 2));
await b.close();
