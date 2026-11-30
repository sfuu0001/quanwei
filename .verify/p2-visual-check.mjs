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
  // 一张折扣券（discountValue=0.88 是折扣率，不是金额）+ 核销流水一条真实抵扣12
  localStorage.setItem('obsidian_merchant_coupons', JSON.stringify([
    { id: 'c1', code: 'D-88', title: '八八折券', couponType: 'discount_percent', discountValue: 0.88, minSpend: 0, status: 'active', createdAt: '2026-11-30', issuedCount: 10, usedCount: 1, truckScopeType: 'all_trucks' }
  ]));
  localStorage.setItem('obsidian_coupon_redemption_logs', JSON.stringify([
    { id: 'r1', at: Date.now(), couponId: 'c1', couponCode: 'D-88', discountAmount: 12, orderNo: 'O1', truckId: 'truck-01', memberName: '测试' }
  ]));
  localStorage.setItem('obsidian_members_crm::truck-01', JSON.stringify([
    { id: 'm1', name: '真实会员', phone: '13800138000', tier: 'gold', registeredAt: '2026-11-25', lastVisit: '今天' }
  ]));
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 150)));
await p.goto('http://127.0.0.1:4197/merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(5000);
await p.evaluate(() => { const el = Array.from(document.querySelectorAll('button')).find((e) => /营销活动/.test(e.textContent || '') && (e.textContent || '').length < 12); if (el) el.click(); });
await p.waitForTimeout(2200);
const t = await p.evaluate(() => document.body.innerText);
console.log('P2 让利口径=¥12(非0.88):', /核销实际抵扣合计/.test(t) && /¥12/.test(t) && !/¥1\b/.test(t));
console.log('P2 流水核验=1条:', /流水核验 1 条/.test(t));
console.log('P2 状态统一(1款发放中):', /1\s*款发放中/.test(t));
// 旧假派券弹窗不再存在
console.log('P2 旧假派券文案已清除:', !t.includes('演示环境无真实客群推送通道') && !t.includes('立即批量派发'));
console.log('[ERR]', JSON.stringify(errs.filter((e) => !/CORS|WebSocket|Failed to load/.test(e))));
await b.close();
