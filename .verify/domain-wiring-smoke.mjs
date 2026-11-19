import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.argv[2] || 'http://127.0.0.1:4174/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

const pageErrors = [];
const consoleAll = [];
const failed = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => consoleAll.push(`[${m.type()}] ${m.text()}`));
page.on('requestfailed', (r) => failed.push(r.url() + ' :: ' + (r.failure()?.errorText || '')));

await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(5000);

const info = await page.evaluate(() => ({
  title: document.title,
  textLen: document.body.innerText.length,
  head: document.body.innerText.slice(0, 300).replace(/\s+/g, ' '),
  rootChildren: document.getElementById('root')?.children.length ?? -1,
  dishCards: document.querySelectorAll('[data-dish-id]').length,
  dishStorageLen: (localStorage.getItem('obsidian_truck_dishes') || '').length
}));

console.log('=== TITLE ===', info.title);
console.log('=== ROOT CHILDREN ===', info.rootChildren);
console.log('=== TEXT LEN ===', info.textLen);
console.log('=== HEAD TEXT ===', info.head);
console.log('=== DISH CARDS ===', info.dishCards, ' dishStorageLen=', info.dishStorageLen);
console.log('=== PAGE ERRORS (' + pageErrors.length + ') ===');
pageErrors.slice(0, 10).forEach((e) => console.log('  !', e));

const warns = consoleAll.filter((l) => l.indexOf('[warning]') === 0 || l.indexOf('[warn]') === 0);
console.log('=== CONSOLE WARN (' + warns.length + ') ===');
warns.slice(0, 40).forEach((l) => console.log('  w', l));
consoleAll.filter((l) => l.indexOf('[DomainCloud]') >= 0).forEach((l) => console.log('  dc', l.slice(0, 220)));
const errs = consoleAll.filter((l) => l.startsWith('[error]'));
console.log('=== CONSOLE ERROR (' + errs.length + ') ===');
errs.slice(0, 20).forEach((l) => console.log('  e', l));
console.log('=== FAILED REQ (' + failed.length + ') ===');
[...new Set(failed)].slice(0, 15).forEach((e) => console.log('  x', e));

await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/domain-wiring-home.png' });
await browser.close();
