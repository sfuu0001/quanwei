import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });
const mkCtx = async (mode, scope) => {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
  await ctx.addInitScript(({ mode, scope }) => {
    localStorage.setItem('obsidian_merchant_auth', JSON.stringify({ isLoggedIn: true, phone: '13800000000', staffId: 's1', staffNo: 'M001', name: '审计', role: 'manager', roleTitle: '店长', permissions: [], loginAt: Date.now(), scope }));
    localStorage.setItem('obsidian_user_role', 'merchant');
    localStorage.setItem('obsidian_merchant_selected_truck', '"truck-01"');
    localStorage.setItem('obsidian_active_truck_id', '"truck-01"');
    localStorage.setItem('obsidian_merchant_view_mode', JSON.stringify(mode));
    // 三张券：全车通用 / 01专属 / 02专属
    localStorage.setItem('obsidian_merchant_coupons', JSON.stringify([
      { id: 'c1', code: 'ALL-1', title: '全车通用券', couponType: 'amount_cut', discountValue: 5, minSpend: 0, status: 'active', createdAt: '2026-11-30', truckScopeType: 'all_trucks' },
      { id: 'c2', code: 'T1-1', title: '甲车专属券', couponType: 'amount_cut', discountValue: 8, minSpend: 0, status: 'active', createdAt: '2026-11-30', truckScopeType: 'specific_trucks', applicableTruckIds: ['truck-01'] },
      { id: 'c3', code: 'T2-1', title: '乙车专属券', couponType: 'amount_cut', discountValue: 9, minSpend: 0, status: 'active', createdAt: '2026-11-30', truckScopeType: 'specific_trucks', applicableTruckIds: ['truck-02'] }
    ]));
  }, { mode, scope });
  return ctx;
};
const openMarketing = async (p) => {
  await p.goto('http://127.0.0.1:4195/merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(5000);
  await p.evaluate(() => { const el = Array.from(document.querySelectorAll('button')).find((e) => /营销活动/.test(e.textContent || '') && (e.textContent || '').length < 12); if (el) el.click(); });
  await p.waitForTimeout(2200);
};

// 1) 01 单车视角：只见全车通用+01专属，不见02专属
{
  const ctx = await mkCtx('single', 'all');
  const p = await ctx.newPage();
  await openMarketing(p);
  const t = await p.evaluate(() => document.body.innerText);
  console.log('P1 01视角: 全车券=' + t.includes('全车通用券') + ' 甲车券=' + t.includes('甲车专属券') + ' 乙车券=' + t.includes('乙车专属券') + ' (期望 true,true,false)');
  const dispatch = await p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((e) => (e.textContent || '').trim() === '定向派券'); return b ? b.disabled : null; });
  console.log('P1 01视角派券按钮 disabled=' + dispatch + ' (期望 false)');
  await ctx.close();
}
// 2) 00 权威视角：三张券全见，派券按钮禁用
{
  const ctx = await mkCtx('authority', 'all');
  const p = await ctx.newPage();
  await openMarketing(p);
  const t = await p.evaluate(() => document.body.innerText);
  console.log('P1 00视角: 全车券=' + t.includes('全车通用券') + ' 甲车券=' + t.includes('甲车专属券') + ' 乙车券=' + t.includes('乙车专属券') + ' (期望 true,true,true)');
  const dispatch = await p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((e) => (e.textContent || '').trim() === '定向派券'); return b ? b.disabled : null; });
  console.log('P1 00视角派券按钮 disabled=' + dispatch + ' (期望 true)');
  await ctx.close();
}
// 3) 门店账号（scope=store）派券按钮禁用
{
  const ctx = await mkCtx('single', 'store');
  const p = await ctx.newPage();
  await openMarketing(p);
  const dispatch = await p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((e) => (e.textContent || '').trim() === '定向派券'); return b ? b.disabled : null; });
  console.log('P1 门店账号派券按钮 disabled=' + dispatch + ' (期望 false, 因role=manager)');
  await ctx.close();
}
await b.close();
