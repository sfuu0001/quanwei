// 运营台截图探针（只读，不改业务代码）
// 用法: node .verify/shot-opsdeck.mjs [标签] [宽度] [高度]
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
import fs from 'fs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const TAG = process.argv[2] || 'base';
const W = Number(process.argv[3] || 1440);
const H = Number(process.argv[4] || 900);
const ORIGIN = 'http://localhost:3000';

const SESSION = {
  isLoggedIn: true,
  phone: '13800000000',
  staffId: 'staff-01',
  staffNo: 'M001',
  name: '本地演示店长',
  role: 'manager',
  roleTitle: '店长',
  permissions: [
    'staff:manage_members', 'contingency:view', 'contingency:rollback', 'pos:checkout',
    'loss:record', 'menu:status_toggle', 'menu:price_edit', 'supply:order',
    'orders:view', 'orders:operate', 'tables:view', 'tables:operate', 'report:view'
  ],
  loginAt: Date.now()
};

// 构造演示单：一部分今日在制/已完成/退款，一部分昨日同时间段
const now = new Date();
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const yestNow = new Date(now.getTime() - 86400000);
const pad = (n) => String(n).padStart(2, '0');
const hhmmss = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

function mk({ no, minAgo, status, channel, amount, tableCode, base, refundReason }) {
  // minAgo = 多少分钟前（正数）
  const t = new Date(base.getTime() - minAgo * 60000);
  const o = {
    id: 'demo-' + no,
    orderNo: no,
    status,
    statusText: status,
    channel,
    channelType: channel,
    orderType: channel === 'delivery' ? 'delivery' : channel === 'pickup' ? 'pickup' : 'dine_in',
    totalAmount: amount,
    merchantNetPayout: amount,
    createdTime: hhmmss(t),
    // 模拟云端行级 updated_at（ISO）——运营台按日聚合靠它锚定日期
    updatedAt: t.toISOString(),
    tableCode,
    items: [{ name: '黑松露墨汁手工玉棋', quantity: 2, price: 88, options: '' }],
    customerName: '演示顾客',
    phone: '13900000000'
  };
  if (refundReason) { o.refundReason = refundReason; o.refundStatus = 'pending'; }
  return o;
}

const orders = [
  mk({ no: 'UR-DIN-8001', minAgo: 18, status: 'cooking', channel: 'dine_in', amount: 248, tableCode: 'A03', base: now }),
  mk({ no: 'UR-DIN-8002', minAgo: 42, status: 'cooking', channel: 'dine_in', amount: 168, tableCode: 'B02', base: now }),
  mk({ no: 'UR-TAK-8003', minAgo: 8, status: 'pending', channel: 'pickup', amount: 88, base: now }),
  mk({ no: 'UR-DEL-8004', minAgo: 55, status: 'waiting_pickup', channel: 'delivery', amount: 128, base: now }),
  mk({ no: 'UR-DEL-8005', minAgo: 70, status: 'delivering', channel: 'delivery', amount: 96, base: now }),
  mk({ no: 'UR-DIN-8006', minAgo: 120, status: 'completed', channel: 'dine_in', amount: 316, base: now }),
  mk({ no: 'UR-DIN-8007', minAgo: 150, status: 'completed', channel: 'dine_in', amount: 204, base: now }),
  mk({ no: 'UR-TAK-8008', minAgo: 95, status: 'completed', channel: 'pickup', amount: 76, base: now }),
  mk({ no: 'UR-DEL-8009', minAgo: 40, status: 'refund_pending', channel: 'delivery', amount: 132, base: now, refundReason: '配送超时' }),
  mk({ no: 'UR-DIN-8010', minAgo: 200, status: 'refunded', channel: 'dine_in', amount: 152, base: now, refundReason: '菜品与描述不符' }),
  mk({ no: 'UR-DEL-8011', minAgo: 260, status: 'refunded', channel: 'delivery', amount: 88, base: now, refundReason: '配送超时' }),
  // 昨日同时段
  mk({ no: 'UR-DIN-7901', minAgo: 30, status: 'completed', channel: 'dine_in', amount: 220, base: yestNow }),
  mk({ no: 'UR-DIN-7902', minAgo: 90, status: 'completed', channel: 'dine_in', amount: 180, base: yestNow }),
  mk({ no: 'UR-TAK-7903', minAgo: 60, status: 'completed', channel: 'pickup', amount: 92, base: yestNow }),
  mk({ no: 'UR-DEL-7904', minAgo: 140, status: 'completed', channel: 'delivery', amount: 140, base: yestNow })
];

const tables = [
  { id: 't1', code: 'A01', zone: 'main', status: 'idle', seats: 4, elapsedMinutes: 0 },
  { id: 't2', code: 'A02', zone: 'main', status: 'dining', seats: 4, elapsedMinutes: 46 },
  { id: 't3', code: 'A03', zone: 'main', status: 'dining', seats: 2, elapsedMinutes: 18 },
  { id: 't4', code: 'A04', zone: 'main', status: 'reserved', seats: 4, elapsedMinutes: 0 },
  { id: 't5', code: 'B01', zone: 'booth', status: 'idle', seats: 6, elapsedMinutes: 0 },
  { id: 't6', code: 'B02', zone: 'booth', status: 'dining', seats: 6, elapsedMinutes: 102 },
  { id: 't7', code: 'B03', zone: 'booth', status: 'cleaning', seats: 6, elapsedMinutes: 0 },
  { id: 't8', code: 'C01', zone: 'outdoor', status: 'dining', seats: 4, elapsedMinutes: 34 },
  { id: 't9', code: 'C02', zone: 'outdoor', status: 'idle', seats: 4, elapsedMinutes: 0 }
];

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-device-scale-factor=1']
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const page = await ctx.newPage();

const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 300)));

await page.goto(ORIGIN + '/?role=merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
// 关键：必须在文档创建时注入（addInitScript），否则 React 挂载后会用自己的空 state 覆盖 localStorage
await ctx.addInitScript(({ s, o, t }) => {
  try {
    localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
    localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('operations_deck'));
    localStorage.setItem('obsidian_truck_orders', JSON.stringify(o));
    localStorage.setItem('obsidian_dining_tables', JSON.stringify(t));
    // 清掉旧的布局偏好，否则新卡片（refund）会被上次保存的 charts 列表挡掉
    localStorage.removeItem('obsidian_ops_layout_v1');
  } catch (e) { /* ignore */ }
}, { s: SESSION, o: orders, t: tables });

await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
// 等运营台出现：巨指标「今日营收」或指挥条
await page.waitForSelector('text=运营总控', { timeout: 45000 }).catch(() => {});
await page.waitForFunction(() => document.body.innerText.includes('今日营收'), { timeout: 45000 }).catch(() => {});
await page.waitForTimeout(4500); // 等数字滚动动画走完（项目铁律：3.5s）

const info = await page.evaluate(() => {
  const txt = document.body.innerText;
  const cards = [...document.querySelectorAll('.ops-card')].length;
  return {
    hasDeck: txt.includes('今日营收'),
    cards,
    scrollH: document.documentElement.scrollHeight,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
    headings: [...document.querySelectorAll('h1,h2,h3')].map((e) => e.innerText.trim()).filter(Boolean).slice(0, 30)
  };
});

const cdp = await ctx.newCDPSession(page);
const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
fs.writeFileSync(`.verify/opsdeck-${TAG}.png`, Buffer.from(shot.data, 'base64'));

// 滚动主内容区到底，截下半屏（三端对比 / 履约漏斗 / 支付方式 / 事件流）
const scrolled = await page.evaluate(() => {
  const all = [...document.querySelectorAll('*')];
  const cands = all
    .filter((el) => el.scrollHeight > el.clientHeight + 80 && getComputedStyle(el).overflowY !== 'visible')
    .sort((a, b) => b.scrollHeight - b.clientHeight - (a.scrollHeight - a.clientHeight));
  const t = cands[0];
  if (!t) return null;
  t.scrollTop = t.scrollHeight;
  return { cls: t.className?.toString().slice(0, 60), h: t.scrollHeight, ch: t.clientHeight };
});
await page.waitForTimeout(1200);
const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(`.verify/opsdeck-${TAG}-bottom.png`, Buffer.from(shot2.data, 'base64'));

const texts = await page.evaluate(() => {
  const t = document.body.innerText;
  const pick = (kw, n = 120) => {
    const i = t.indexOf(kw);
    return i >= 0 ? t.slice(i, i + n).replace(/\n+/g, ' | ') : null;
  };
  return {
    revenue: pick('今日营收', 80),
    channel: pick('三端对比', 200),
    funnel: pick('履约漏斗', 160),
    payment: pick('支付方式', 160),
    events: pick('事件流', 160),
    tables: pick('台位热区', 120)
  };
});

await browser.close();
console.log(JSON.stringify({ tag: TAG, size: `${W}x${H}`, ...info, scrolled, texts, errors: errors.slice(0, 8) }, null, 2));
