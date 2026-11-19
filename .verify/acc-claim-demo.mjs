import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';

// —— 测试 A：启动期写请求（含 15s 长观察，排除「await 播种」延迟写）——
async function phaseStartup() {
  const ctx = await chromium.launchPersistentContext('C:/Users/Public/wb-p0-ws/.verify/acc-profile-a', {
    executablePath: EXE, headless: true, viewport: { width: 1440, height: 900 }
  }).catch(() => null);
  let context = ctx;
  let browser = null;
  if (!context) {
    browser = await chromium.launch({ executablePath: EXE, headless: true });
    context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  }
  const page = await context.newPage();
  const writes = [];
  context.on('request', (r) => {
    const u = r.url();
    if (u.indexOf('/.cloud/database/rest/') < 0) return;
    if (r.method() === 'GET' || r.method() === 'HEAD') return;
    writes.push(r.method() + ' ' + u + ' :: ' + (r.postData() || '').slice(0, 300));
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(15000);
  const out = {
    writes,
    dishes: await page.evaluate(() => JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]').length),
    userCoupons: await page.evaluate(() => (localStorage.getItem('obsidian_user_coupons') || 'NULL'))
  };
  await page.close();
  if (browser) await browser.close(); else await context.close();
  return out;
}

// —— 测试 B：基线未建立时，用户手动领券是否把演示券整包上行 ——
async function phaseClaim() {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const writes = [];
  const logs = [];
  context.on('request', (r) => {
    const u = r.url();
    if (u.indexOf('/.cloud/database/rest/') < 0) return;
    if (r.method() === 'GET' || r.method() === 'HEAD') return;
    writes.push(r.method() + ' ' + u + ' :: ' + (r.postData() || '').slice(0, 400));
  });
  page.on('console', (m) => { if (m.text().indexOf('[DomainCloud]') >= 0) logs.push(m.text().slice(0, 260)); });

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  const baseline = { writes: writes.length, coupons: await page.evaluate(() => localStorage.getItem('obsidian_user_coupons')) };
  console.log('[B] 启动 5s 后：写请求=', writes.length, ' 本地券=', baseline.coupons);

  // 找领券按钮：首页 → 福利/券中心入口。先枚举所有可点击文本中的「领」
  const found = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('button, [role="button"], a').forEach((el) => {
      const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
      if (/领取|领券|立即领|收下/.test(t)) out.push(t.slice(0, 40));
    });
    return out;
  });
  console.log('[B] 首页领券类按钮:', JSON.stringify(found.slice(0, 10)));

  // 若无，点「我的」→ 券包
  if (found.length === 0) {
    await page.getByText('我的', { exact: true }).last().click().catch(() => {});
    await page.waitForTimeout(2500);
    const f2 = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('button, [role="button"], a').forEach((el) => {
        const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
        if (/领取|领券|立即领|收下|优惠券|券包/.test(t)) out.push(t.slice(0, 40));
      });
      return out;
    });
    console.log('[B] 「我的」页券相关入口:', JSON.stringify(f2.slice(0, 15)));
  }

  // 直接调用应用内单点（等价于点「领取」按钮：newRecord + saveUserCouponRecords([newRecord, ...userCoupons])）
  // 通过模块无法直接拿到，改为模拟真实点击：查找「领券中心」
  const centerBtn = page.getByText('领券中心', { exact: false });
  if (await centerBtn.count() > 0) {
    await centerBtn.first().click().catch(() => {});
    await page.waitForTimeout(2500);
  }
  const claimBtns = page.getByText(/领取|立即领|收下/, { exact: false });
  const n = await claimBtns.count();
  console.log('[B] 可点领券按钮数=', n);
  if (n > 0) {
    await claimBtns.first().click({ timeout: 5000 }).catch((e) => console.log('[B] 点击失败', e.message));
    await page.waitForTimeout(4000);
  }
  console.log('[B] 领券后写请求=', writes.length);
  writes.forEach((w) => console.log('   WRITE ' + w));
  console.log('[B] 领券后本地券条数=', await page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('obsidian_user_coupons') || '[]').length; } catch { return -1; }
  }));
  logs.forEach((l) => console.log('   LOG ' + l));
  await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-claim.png' });
  await browser.close();
}

const a = await phaseStartup();
console.log('=== [A 启动期 15s] 写请求=' + a.writes.length + ' 本地菜品=' + a.dishes + ' 本地券=' + a.userCoupons);
a.writes.forEach((w) => console.log('   WRITE ' + w));
await phaseClaim();
