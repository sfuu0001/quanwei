import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const TARGET = process.argv[2] || 'http://127.0.0.1:4174/';

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--host-resolver-rules=MAP urbradar.com 8.218.78.55', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();

const external = [];
page.on('request', (r) => {
  const u = new URL(r.url());
  const local = u.hostname === '127.0.0.1' && u.port === '4174';
  if (!local) external.push({ host: u.host, path: u.pathname + u.search, method: r.method(), type: r.resourceType() });
});

await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
await page.waitForTimeout(8000);

const byHost = {};
for (const e of external) (byHost[e.host] ||= []).push(e);
console.log('===== 非同源请求明细 =====');
for (const [h, list] of Object.entries(byHost)) {
  console.log('\n[' + h + ']  共 ' + list.length + ' 次');
  const uniq = [...new Set(list.map((x) => x.method + ' ' + x.path))];
  uniq.slice(0, 12).forEach((x) => console.log('   ' + x));
  if (uniq.length > 12) console.log('   ... 另有 ' + (uniq.length - 12) + ' 种');
}

await browser.close();
