// P0-2 复测：模拟「云可写」环境，确认首次用户操作不再把演示券推上云
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';
const MODE = process.argv[2] || 'cloud-ok'; // cloud-ok | cloud-down

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();

const writes = [];
const errors = [];

// 拦截所有云请求，模拟生产可写（绕过本地 PNA/CORS 限制）
await page.route('**/.cloud/database/rest/**', async (route) => {
  const req = route.request();
  const url = req.url();
  const method = req.method();
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  };
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

  if (method !== 'GET') {
    let body = '';
    try { body = req.postData() || ''; } catch { /* ignore */ }
    let ids = [];
    try {
      const parsed = JSON.parse(body);
      ids = (Array.isArray(parsed) ? parsed : [parsed]).map((r) => r.record_id || r.id || r.uid);
    } catch { /* ignore */ }
    writes.push({ method, path: url.split('/rest/')[1]?.split('?')[0], rows: ids.length, ids: ids.slice(0, 8) });
  }

  if (MODE === 'cloud-down') {
    return route.fulfill({ status: 503, headers: cors, body: '{"message":"simulated down"}' });
  }

  // cloud-ok：GET 返回空表（模拟全新环境），写操作返回 201
  if (method === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
  return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '' });
});

page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(6000);
const writesAfterBoot = writes.length;
const bootDetail = JSON.parse(JSON.stringify(writes));

// 用户首次真实操作：领一张券（走 DynamicFeeds 的领券路径较难定位，这里直接调 engine 的写入入口，
// 等价于「用户点了领取」—— 这会走到 saveUserCouponRecords）
await page.evaluate(() => {
  const raw = localStorage.getItem('obsidian_user_coupons');
  const list = raw ? JSON.parse(raw) : [];
  const next = [
    { userCouponId: 'real-user-claim-001', couponId: 'cpn-vip5',
      coupon: { id: 'cpn-vip5', code: 'UR-VIP5', title: 'VIP专属', couponType: 'amount_cut',
                discountValue: 5, minSpend: 0, scopeType: 'all_dishes', timeSlotType: 'all_day',
                dayRestriction: 'all_week', designStyle: 'black_gold', totalQuantity: 0,
                issuedCount: 0, usedCount: 0, status: 'active', expireDate: '2027-12-31',
                createdAt: '2026-11-08' },
      status: 'available', acquiredAt: new Date().toISOString() },
    ...list,
  ];
  localStorage.setItem('obsidian_user_coupons', JSON.stringify(next));
  window.dispatchEvent(new StorageEvent('storage', {
    key: 'obsidian_user_coupons', newValue: JSON.stringify(next),
    storageArea: window.localStorage, bubbles: true,
  }));
});
await page.waitForTimeout(4000);

console.log(`=== MODE=${MODE} ===`);
console.log(`启动期写请求数: ${writesAfterBoot}`);
bootDetail.forEach((w) => console.log(`  [boot] ${w.method} ${w.path} rows=${w.rows} ids=${JSON.stringify(w.ids)}`));
console.log(`用户操作后写请求总数: ${writes.length}`);
writes.slice(writesAfterBoot).forEach((w) => console.log(`  [op]   ${w.method} ${w.path} rows=${w.rows} ids=${JSON.stringify(w.ids)}`));
console.log(`pageerror: ${errors.length}`);
errors.slice(0, 3).forEach((e) => console.log('   ! ' + e));

const userCouponWrites = writes.filter((w) => w.path === 'user_coupons');
const demoLeak = userCouponWrites.some((w) => w.ids.some((i) => /^uc-[1-6]$/.test(String(i))));
console.log(`\n=== 演示券是否被推上云: ${demoLeak ? '是 <<< 缺陷复现' : '否'} ===`);
await browser.close();
process.exit(demoLeak ? 1 : 0);
