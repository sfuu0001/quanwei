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
  if (r.method() === 'GET' || r.method() === 'HEAD' || u.indexOf('/devices') >= 0) return;
  let b = r.postData() || ''; let n = -1; let ids = [];
  try { const j = JSON.parse(b); const arr = Array.isArray(j) ? j : [j]; n = arr.length; ids = arr.map((x) => x.record_id || x.id || x.uid); } catch {}
  writes.push({ m: r.method(), u, rows: n, ids, body: b });
});
page.on('pageerror', (e) => console.log('  PAGEERROR ' + String(e).slice(0, 200)));

await page.goto('http://127.0.0.1:4174/');
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6000);

await page.getByText('我的', { exact: true }).last().click({ timeout: 10000 });
await page.waitForTimeout(2500);
await page.getByText(/优惠券|券包/, { exact: false }).first().click({ timeout: 8000 });
await page.waitForTimeout(2500);
console.log('[券包页已开] 当前 tab 文本预览:', (await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200))));

const chip = page.getByText('+UR-VIP5', { exact: true });
console.log('[chip 数]', await chip.count());
await chip.first().click({ timeout: 8000 });
await page.waitForTimeout(1500);
console.log('[点击后] 输入框值=', await page.evaluate(() => { const i = document.querySelector('input[placeholder*="兑换码"]'); return i ? i.value : 'NO_INPUT'; }));
console.log('[点击后] 本地券=', await page.evaluate(() => (localStorage.getItem('obsidian_user_coupons') || 'NULL').slice(0, 80)));

// 若 chip 只填输入框，则提交表单
const val = await page.evaluate(() => { const i = document.querySelector('input[placeholder*="兑换码"]'); return i ? i.value : ''; });
if (val === 'UR-VIP5') {
  await page.getByText('立即兑换', { exact: true }).click({ timeout: 8000 });
  await page.waitForTimeout(4000);
}
const after = await page.evaluate(() => {
  const raw = localStorage.getItem('obsidian_user_coupons');
  let n = -1; try { n = JSON.parse(raw || '[]').length; } catch {}
  return { n, raw: (raw || 'NULL').slice(0, 300) };
});
console.log('[兑换后] 本地券条数=', after.n, ' raw=', after.raw);

console.log('=== 非 devices 写请求 ' + writes.length + ' 条 ===');
writes.forEach((w) => {
  console.log(`  WRITE ${w.m} ${w.u}`);
  console.log(`    rows=${w.rows} ids=${JSON.stringify(w.ids)}`);
  console.log(`    body=${w.body.slice(0, 900)}`);
});
await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-redeem.png' });
await browser.close();
