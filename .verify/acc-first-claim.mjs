import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({
  executablePath: EXE, headless: true,
  args: ['--disable-web-security', '--disable-features=IsolateOrigins,site-per-process', '--no-sandbox']
});
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();

// 拦截写请求：直接 abort，一次都不真正落库（这是只读验收）
const intercepted = [];
await page.route('**/.cloud/database/rest/**', async (route) => {
  const r = route.request();
  const m = r.method();
  const u = r.url();
  if (/\/devices/.test(u) || m === 'GET' || m === 'HEAD') return route.continue();
  let b = r.postData() || ''; let n = -1; let ids = []; let sample = '';
  try {
    const j = JSON.parse(b); const arr = Array.isArray(j) ? j : [j];
    n = arr.length; ids = arr.map((x) => x.record_id || x.id || x.uid);
    sample = JSON.stringify(arr.slice(0, 2), null, 0).slice(0, 700);
  } catch {}
  intercepted.push({ m, table: u.split('/rest/')[1].split('?')[0], rows: n, ids, sample });
  return route.abort('failed'); // 模拟网络失败 —— 与本地 CORS 表现不同，但足以证明「代码有尝试上行」
});

await page.goto('http://127.0.0.1:4174/');
await page.evaluate(() => localStorage.clear());
// 场景 A：云端不可达（本地 CORS/拦截会让 pull 失败）+ 无 ucp 键
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(7000);
console.log('=== [场景A] 启动后（pull 失败，基线未建立）拦截到的写请求 =', intercepted.length, '===');
intercepted.forEach((w) => console.log(`  ${w.m} ${w.table} rows=${w.rows} ids=${JSON.stringify(w.ids)}`));

const before = intercepted.length;
// 直接触发应用内唯一写入口：走到券包页，用兑换码（真实 UI 路径）
await page.getByText('我的', { exact: true }).last().click({ timeout: 10000 });
await page.waitForTimeout(2000);
await page.getByText(/优惠券|券包/, { exact: false }).first().click({ timeout: 8000 });
await page.waitForTimeout(2000);
const input = page.locator('input[placeholder*="兑换码"]');
await input.fill('UR-VIP5');
await input.press('Enter');
await page.waitForTimeout(4000);

const after = intercepted.length;
console.log(`=== [场景A·首次兑换] 新增写请求 = ${after - before} ===`);
intercepted.slice(before).forEach((w) => {
  console.log(`  ${w.m} ${w.table} rows=${w.rows}`);
  console.log(`    ids=${JSON.stringify(w.ids)}`);
  console.log(`    sample=${w.sample}`);
});
const local = await page.evaluate(() => {
  const raw = localStorage.getItem('obsidian_user_coupons');
  let n = -1; try { n = JSON.parse(raw || '[]').length; } catch {}
  return { n, head: (raw || 'NULL').slice(0, 120) };
});
console.log('  [本地券]', JSON.stringify(local));
await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-first-claim.png' });
await browser.close();
