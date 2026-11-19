import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.argv[2] || 'http://8.218.78.55/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

const errors = [];
const failed = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('requestfailed', (r) => failed.push(r.url() + ' :: ' + (r.failure()?.errorText || '')));
page.on('response', (r) => {
  if (r.status() >= 400) failed.push('HTTP ' + r.status() + ' ' + r.url());
});

await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(3000);

const info = await page.evaluate(() => ({
  title: document.title,
  textLen: document.body.innerText.length,
  head: document.body.innerText.slice(0, 400).replace(/\s+/g, ' '),
  canvasCount: document.querySelectorAll('canvas').length,
  rootChildren: document.getElementById('root')?.children.length ?? -1,
}));

console.log('=== TITLE ===', info.title);
console.log('=== ROOT CHILDREN ===', info.rootChildren);
console.log('=== TEXT LEN ===', info.textLen);
console.log('=== HEAD TEXT ===', info.head);
console.log('=== PAGE ERRORS (' + errors.length + ') ===');
errors.slice(0, 10).forEach((e) => console.log('  !', e));
console.log('=== FAILED REQ (' + failed.length + ') ===');
[...new Set(failed)].slice(0, 15).forEach((e) => console.log('  x', e));

await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/smoke-home-20261108.png', fullPage: false });
await browser.close();

const ok = errors.length === 0 && info.rootChildren > 0 && info.textLen > 100;
console.log('=== VERDICT ===', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
