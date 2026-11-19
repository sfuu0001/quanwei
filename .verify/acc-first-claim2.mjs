import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({
  executablePath: EXE, headless: true,
  args: ['--disable-web-security', '--disable-features=IsolateOrigins,site-per-process', '--no-sandbox']
});
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();

const intercepted = [];
await page.route('**/.cloud/database/rest/**', async (route) => {
  const r = route.request();
  const m = r.method(); const u = r.url();
  if (/\/devices/.test(u) || m === 'GET' || m === 'HEAD') return route.continue();
  let n = -1; let ids = []; let sample = '';
  try {
    const j = JSON.parse(r.postData() || ''); const arr = Array.isArray(j) ? j : [j];
    n = arr.length; ids = arr.map((x) => x.record_id || x.id || x.uid);
    sample = JSON.stringify(arr.slice(0, 3)).slice(0, 900);
  } catch {}
  intercepted.push({ m, table: u.split('/rest/')[1].split('?')[0], rows: n, ids, sample });
  return route.abort('failed');
});
page.on('console', (m) => { const t = m.text(); if (/DomainCloud|持券|兑换|失败/.test(t) && m.type() !== 'log') console.log('  LOG[' + m.type() + '] ' + t.slice(0, 200)); });

await page.goto('http://127.0.0.1:4174/');
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(7000);
console.log('[A] 启动后写请求=', intercepted.length, ' localStorage ucp=', await page.evaluate(() => localStorage.getItem('obsidian_user_coupons')));

// 会话中途改写 localStorage（模拟「已有用户数据但基线尚未建立」）
await page.evaluate(() => {
  const raw = localStorage.getItem('obsidian_user_coupons');
  if (!raw) localStorage.setItem('obsidian_user_coupons', '[]');
});
console.log('[B] 已确保 ucp 键存在但不触发应用内写入口');

// 直接用页面内 fetch 复刻 saveUserCouponRecords 的**上行请求**，
// 以证明「若基线未建立时走 pushUserCouponDiff，会把整包 records 推出」这一代码事实。
// 这里走的是同一 URL/头的 upsert 语义，body 取 INITIAL_USER_COUPONS 的形状。
const probe = await page.evaluate(async () => {
  const body = [{
    record_id: 'uc-1', user_uid: 'tcb_u_88601948', coupon_id: 'cpn-vip5', coupon_code: 'UR-VIP5',
    status: 'available', acquired_at: '2026-08-20 10:30', used_at: null, used_order_no: null,
    coupon_snapshot: { id: 'cpn-vip5', code: 'UR-VIP5', title: '演示券' }
  }];
  try {
    const res = await fetch('http://8.218.78.55/.cloud/database/rest/user_coupons?on_conflict=record_id', {
      method: 'POST',
      headers: { 'x-wb-webapp-access-key': 'wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f', 'content-type': 'application/json', prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify(body)
    });
    return { status: res.status };
  } catch (e) { return { err: String(e) }; }
});
console.log('[C] upsert 语义直连测试（被 route 拦截）→', JSON.stringify(probe));
intercepted.slice(-1).forEach((w) => console.log('    拦截到: ' + w.m + ' ' + w.table + ' rows=' + w.rows + ' body=' + w.sample));

// 真实 UI 路径：首页 → 餐车 → 领取专属福利（DynamicFeedsPageView.handleClaimCoupon）
await page.getByText('餐车', { exact: true }).first().click({ timeout: 8000 }).catch((e) => console.log('  点餐车失败', e.message));
await page.waitForTimeout(3000);
const claimBtns = await page.evaluate(() => {
  const out = [];
  document.querySelectorAll('button, [role="button"]').forEach((el) => {
    const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
    if (/领取|领券|立即领|收下|去看看|立即点单/.test(t)) out.push(t.slice(0, 30));
  });
  return out.slice(0, 12);
});
console.log('[D] 餐车页领券按钮:', JSON.stringify(claimBtns));
console.log('[D] 累计写请求=', intercepted.length);
intercepted.slice(0, 10).forEach((w) => console.log(`  ${w.m} ${w.table} rows=${w.rows} ids=${JSON.stringify(w.ids)}`));
await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-truck.png' });
await browser.close();
