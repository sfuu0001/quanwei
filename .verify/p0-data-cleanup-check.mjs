import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
await ctx.addInitScript(() => {
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify({ isLoggedIn: true, phone: '13800000000', staffId: 's1', staffNo: 'M001', name: '审计', role: 'manager', roleTitle: '店长', permissions: [], loginAt: Date.now(), scope: 'all' }));
  localStorage.setItem('obsidian_user_role', 'merchant');
  localStorage.setItem('obsidian_merchant_selected_truck', '"truck-01"');
  localStorage.setItem('obsidian_active_truck_id', '"truck-01"');
  localStorage.setItem('obsidian_merchant_view_mode', '"single"');
  // 关键：不注入任何券/会员/物料存储，验证空态
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 150)));
await p.goto('http://127.0.0.1:4194/merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(6000);

async function openTab(name) {
  await p.evaluate((n) => {
    const el = Array.from(document.querySelectorAll('button')).find((e) => (e.textContent || '').includes(n) && (e.textContent || '').length < 25);
    if (el) el.click();
  }, name);
  await p.waitForTimeout(1800);
}

// 1) 券面板：无存储 → 统计卡不应显示 5550/3720
await openTab('营销活动');
const couponText = await p.evaluate(() => document.body.innerText);
console.log('P0 券统计无假种子:', !/5550|3720|已让利.*¥32/.test(couponText));
console.log('P0 券面板渲染正常:', couponText.length > 300);

// 2) 会员页：无存储 → 不应出现 4 假会员
await openTab('会员储值');
const memberText = await p.evaluate(() => document.body.innerText);
console.log('P0 会员无假数据:', !/林逸凡|苏明月|周俊杰|陈美玲/.test(memberText));

// 3) 派券抽屉：命中人数应为 0
await openTab('营销活动');
await p.evaluate(() => {
  const el = Array.from(document.querySelectorAll('button')).find((e) => (e.textContent || '').includes('定向派券'));
  if (el) el.click();
});
await p.waitForTimeout(1500);
const audienceText = await p.evaluate(() => document.body.innerText);
console.log('P0 派券抽屉无假会员:', !/林逸凡|苏明月|周俊杰|陈美玲/.test(audienceText));

// 4) 存储不被假数据固化
const storage = await p.evaluate(() => ({
  coupons: localStorage.getItem('obsidian_merchant_coupons'),
  members: localStorage.getItem('obsidian_members_crm::truck-01'),
  userCoupons: localStorage.getItem('obsidian_user_coupons')
}));
console.log('P0 存储未固化假数据:', JSON.stringify(storage));
console.log('[ERR]', JSON.stringify(errs.filter((e) => !/CORS|WebSocket|Failed to load/.test(e))));
await b.close();
