import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({
  executablePath: EXE, headless: true,
  args: ['--disable-web-security', '--disable-features=IsolateOrigins,site-per-process', '--no-sandbox']
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

const writes = [];
const reqs = [];
ctx.on('request', (r) => {
  const u = r.url();
  if (u.indexOf('/.cloud/database/rest/') < 0) return;
  reqs.push({ m: r.method(), u, h: r.headers(), b: (r.postData() || '') });
  if (r.method() !== 'GET' && r.method() !== 'HEAD') writes.push({ m: r.method(), u, b: (r.postData() || '').slice(0, 600) });
});
page.on('console', (m) => { if (m.text().indexOf('[DomainCloud]') >= 0) console.log('   LOG ' + m.text().slice(0, 400)); });

await page.goto('http://127.0.0.1:4174/');
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(8000);

console.log('=== [探针] 启动 8s 后 rest 请求数=', reqs.length, ' 写请求=', writes.length, ' ===');
writes.forEach((w) => console.log('  WRITE ' + w.m + ' ' + w.u + '\n        body: ' + w.b));
const dishWrites = writes.filter((w) => /\/dishes/.test(w.u));
const ucWrites = writes.filter((w) => /\/user_coupons/.test(w.u));
const cpWrites = writes.filter((w) => /\/coupons/.test(w.u));
const pfWrites = writes.filter((w) => /\/profiles/.test(w.u));
console.log(`  dishes 写=${dishWrites.length} user_coupons 写=${ucWrites.length} coupons 写=${cpWrites.length} profiles 写=${pfWrites.length}`);
if (dishWrites.length) {
  try {
    const body = JSON.parse(dishWrites[0].b.length >= 600 ? 'null' : '[]');
  } catch {}
  console.log('  dishes 首条 body 前 300:', dishWrites[0].b.slice(0, 300));
}
// 抓一个真实 dishes 写请求的完整 postData 条数（用 route 捕获更可靠，这里用 request 的 body 长度估算）
console.log('  dishes 写请求 body 总长=', dishWrites.map((w) => w.b.length));
const st = await page.evaluate(() => ({
  dishCount: JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]').length,
  couponCount: (() => { try { return JSON.parse(localStorage.getItem('obsidian_user_coupons') || '[]').length; } catch { return -1; } })(),
  couponsRaw: (localStorage.getItem('obsidian_user_coupons') || 'NULL').slice(0, 60)
}));
console.log('  [本地状态]', JSON.stringify(st));
await browser.close();
