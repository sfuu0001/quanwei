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
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 150)));
await p.goto('http://127.0.0.1:4198/merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(5000);
await p.evaluate(() => { const el = Array.from(document.querySelectorAll('button')).find((e) => /营销活动/.test(e.textContent || '') && (e.textContent || '').length < 12); if (el) el.click(); });
await p.waitForTimeout(2000);
// 打开新建券表单
await p.evaluate(() => { const el = Array.from(document.querySelectorAll('button')).find((e) => /新建营销优惠券/.test(e.textContent || '')); if (el) el.click(); });
await p.waitForTimeout(1200);
const t = await p.evaluate(() => document.body.innerText);
console.log('P3 UI 指定单品选项存在:', t.includes('指定单品'));
console.log('P3 UI 券表单正常渲染:', t.length > 500);
console.log('[ERR]', JSON.stringify(errs.filter((e) => !/CORS|WebSocket|Failed to load/.test(e))));
await b.close();
