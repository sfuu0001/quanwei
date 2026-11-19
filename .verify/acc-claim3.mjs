import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({
  executablePath: EXE, headless: true,
  args: ['--disable-web-security', '--disable-features=IsolateOrigins,site-per-process', '--no-sandbox']
});
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const writes = [];
ctx.on('request', (r) => {
  const u = r.url();
  if (u.indexOf('/.cloud/database/rest/') < 0) return;
  if (r.method() === 'GET' || r.method() === 'HEAD') return;
  if (u.indexOf('/devices') >= 0) return; // 心跳噪声排除
  let b = r.postData() || ''; let n = -1; let ids = [];
  try { const j = JSON.parse(b); n = Array.isArray(j) ? j.length : 1; ids = (Array.isArray(j) ? j : [j]).map((x) => x.record_id || x.id || x.uid); } catch {}
  writes.push({ m: r.method(), u, rows: n, ids, body: b.slice(0, 1200) });
});
page.on('pageerror', (e) => console.log('  PAGEERROR ' + String(e).slice(0, 200)));

await page.goto('http://127.0.0.1:4174/');
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6000);
console.log('[启动已过，非 devices 写请求=', writes.length + ']');

// 进「我的」→ 券包
await page.getByText('我的', { exact: true }).last().click({ timeout: 10000 });
await page.waitForTimeout(2500);
await page.getByText(/优惠券|券包/, { exact: false }).first().click({ timeout: 8000 });
await page.waitForTimeout(2500);

const quick = page.getByText('+UR-VIP5', { exact: false });
console.log('[快捷码按钮数]', await quick.count());
const beforeLen = await page.evaluate(() => (() => { try { return JSON.parse(localStorage.getItem('obsidian_user_coupons') || '[]').length; } catch { return -1; } })());
await quick.first().click({ timeout: 6000 }).catch((e) => console.log('  点击失败', e.message));
await page.waitForTimeout(4000);
const afterLen = await page.evaluate(() => (() => { try { return JSON.parse(localStorage.getItem('obsidian_user_coupons') || '[]').length; } catch { return -1; } })());
console.log(`[兑换 前本地券=${beforeLen} 后本地券=${afterLen}]`);

// 触发 checkBtn：快捷码可能只是填充输入框，需要点「立即兑换」
const btn = page.getByText('立即兑换', { exact: false });
console.log('[立即兑换按钮数]', await btn.count());
if (await btn.count() > 0) { await btn.first().click({ timeout: 6000 }).catch(() => {}); await page.waitForTimeout(4000); }
const finalLen = await page.evaluate(() => (() => { try { return JSON.parse(localStorage.getItem('obsidian_user_coupons') || '[]').length; } catch { return -1; } })());
const finalRaw = await page.evaluate(() => (localStorage.getItem('obsidian_user_coupons') || 'NULL').slice(0, 200));
console.log(`[点兑换后 本地券=${finalLen}]`);
console.log('[本地券 raw]', finalRaw);

console.log('=== 非 devices 写请求 ' + writes.length + ' 条 ===');
writes.forEach((w) => {
  console.log(`  WRITE ${w.m} ${w.u}\n    rows=${w.rows} ids=${JSON.stringify(w.ids)}\n    ${w.body}`);
});
await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-claim-final.png' });
await browser.close();
