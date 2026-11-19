import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://8.218.78.55/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

const errors = [];
const badReq = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('response', (r) => {
  if (r.status() >= 400 && !r.url().includes('127.0.0.1:17778')) badReq.push(r.status() + ' ' + r.url().split('/').pop());
});

async function probe(label, url) {
  errors.length = 0; badReq.length = 0;
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => errors.push('NAV:' + e.message));
  await page.waitForTimeout(2600);
  const d = await page.evaluate(() => ({
    len: document.body.innerText.replace(/\s+/g, '').length,
    head: document.body.innerText.replace(/\s+/g, ' ').slice(0, 220),
    root: document.getElementById('root')?.children.length ?? -1,
  }));
  console.log(`\n### ${label}  ${url}`);
  console.log(`  root=${d.root} textLen=${d.len}`);
  console.log(`  head: ${d.head}`);
  console.log(`  pageerrors=${errors.length} badReq=${badReq.length}`);
  errors.slice(0, 5).forEach((e) => console.log('   ! ' + e));
  [...new Set(badReq)].slice(0, 6).forEach((e) => console.log('   x ' + e));
  await page.screenshot({ path: `C:/Users/Public/wb-p0-ws/.verify/smoke-${label}.png` });
  return errors.length === 0 && d.root > 0;
}

await probe('merchant-console', BASE + '?role=merchant');
await probe('orders', BASE + '?role=merchant&merchantTab=orders');
await probe('customer-orders', BASE + '?tab=orders');

await browser.close();
