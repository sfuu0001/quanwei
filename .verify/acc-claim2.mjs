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
  let b = r.postData() || '';
  let n = -1;
  try { const j = JSON.parse(b); n = Array.isArray(j) ? j.length : 1; } catch {}
  writes.push({ m: r.method(), u, len: b.length, rows: n, head: b.slice(0, 500) });
});
page.on('pageerror', (e) => console.log('  PAGEERROR ' + String(e).slice(0, 200)));

await page.goto('http://127.0.0.1:4174/');
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(8000);
console.log('=== 启动 8s：写请求=' + writes.length + ' ===');
writes.forEach((w) => console.log(`  WRITE ${w.m} ${w.u}\n    rows=${w.rows} bytes=${w.len}\n    ${w.head}`));
const before = await page.evaluate(() => ({
  uc: (localStorage.getItem('obsidian_user_coupons') || 'NULL').slice(0, 40),
  ucLen: (() => { try { return JSON.parse(localStorage.getItem('obsidian_user_coupons') || '[]').length; } catch { return -1; } })()
}));
console.log('  本地券状态(未交互)=', JSON.stringify(before));

// —— 导航到「我的」——
await page.getByText('我的', { exact: true }).last().click({ timeout: 10000 });
await page.waitForTimeout(3000);
const mineText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 700));
console.log('=== 我的页文本 ===\n' + mineText);
// 券数
const couponNum = await page.evaluate(() => {
  const el = Array.from(document.querySelectorAll('*')).find((e) => /张|优惠券|券/.test(e.innerText || '') && (e.innerText || '').length < 30 && e.children.length === 0);
  return el ? el.innerText.trim() : 'NOT_FOUND';
});
console.log('=== 券数元素 ===', JSON.stringify(couponNum));
await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-mine-mobile.png' });

// —— 进券包页（找「优惠券」入口）——
const couponEntry = page.getByText(/优惠券|券包|领券/, { exact: false });
const cn = await couponEntry.count();
console.log('=== 券包入口数 ===', cn);
if (cn > 0) {
  await couponEntry.first().click({ timeout: 6000 }).catch((e) => console.log('  点击券包失败:', e.message));
  await page.waitForTimeout(3000);
  const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 800));
  console.log('=== 券包页文本 ===\n' + t);
  await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-coupons-mobile.png' });
}
console.log('=== 交互后写请求=', writes.length, ' ===');
writes.forEach((w) => console.log(`  WRITE ${w.m} ${w.u} rows=${w.rows}`));
await browser.close();
