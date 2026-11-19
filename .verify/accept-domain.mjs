import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });

// —— 每次分析都用全新 context（localStorage 天然为空），并显式清一遍 ——
const page = await ctx.newPage();

const writes = [];   // 非 GET 且 url 含 /.cloud/database/rest/
const allRest = [];
const pageErrors = [];
const consoleAll = [];
const failed = [];

ctx.on('request', (r) => {
  const url = r.url();
  if (url.indexOf('/.cloud/database/rest/') < 0) return;
  const m = r.method();
  let body = '';
  try { body = r.postData() || ''; } catch { body = '<unreadable>'; }
  allRest.push({ m, url, bodyLen: body.length });
  if (m !== 'GET' && m !== 'HEAD') writes.push({ m, url, body: body.slice(0, 200) });
});
ctx.on('response', async (res) => {
  const url = res.url();
  if (url.indexOf('/.cloud/database/rest/') < 0) return;
  if (res.request().method() === 'GET') return;
  // 记录 CORS 拦截（浏览器侧 status 0 或 requestfailed）
;
});
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => consoleAll.push(`[${m.type()}] ${m.text()}`));
page.on('requestfailed', (r) => failed.push(r.method() + ' ' + r.url() + ' :: ' + (r.failure()?.errorText || '')));

await page.evaluate(() => {}).catch(() => {});
await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
// 显式清空 localStorage 后再硬刷新，确保首屏从零启动
await page.evaluate(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(6000);

const phaseA = { writes: writes.length, rest: allRest.length };
const startupWrites = writes.slice();

console.log('=== [启动期] 所有 rest 请求 ===');
allRest.slice(0, 60).forEach((r) => console.log(`  ${r.m} ${r.url} (body=${r.bodyLen}B)`));
console.log(`=== [启动期] 总数=${allRest.length}, 写请求=${startupWrites.length} ===`);
startupWrites.forEach((w) => console.log(`  WRITE ${w.m} ${w.url}\n        body: ${w.body}`));

console.log('=== [启动期] DomainCloud console ===');
consoleAll.filter((l) => l.indexOf('[DomainCloud]') >= 0).forEach((l) => console.log('  ' + l.slice(0, 240)));
console.log('=== [启动期] pageerror=' + pageErrors.length + ' ===');
pageErrors.slice(0, 10).forEach((e) => console.log('  ! ' + e.slice(0, 300)));

// —— 页面渲染 ——
const home = await page.evaluate(() => ({
  dishCards: document.querySelectorAll('[data-dish-id]').length,
  dishStorageLen: (localStorage.getItem('obsidian_truck_dishes') || '').length,
  userCoupons: (localStorage.getItem('obsidian_user_coupons') || '').length,
  head: document.body.innerText.slice(0, 160).replace(/\s+/g, ' ')
}));
console.log('=== [首页] ===', JSON.stringify(home));
await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-home.png' });

// —— 逐页访问，「我的」/「购物车」 ——
async function visit(label, fn) {
  const before = { p: pageErrors.length, w: writes.length };
  try { await fn(); } catch (e) { console.log(`  [${label}] 导航异常: ${e.message}`); }
  await page.waitForTimeout(3500);
  const after = { p: pageErrors.length, w: writes.length };
  console.log(`=== [${label}] pageerror 增量=${after.p - before.p}, 写请求增量=${after.w - before.w} ===`);
  writes.slice(before.w).forEach((w) => console.log(`  WRITE ${w.m} ${w.url}\n        body: ${w.body}`));
  await page.screenshot({ path: `C:/Users/Public/wb-p0-ws/.verify/acc-${label}.png` });
}

// 点击底部导航「我的」
await visit('mine', async () => {
  const cand = page.getByText('我的', { exact: true });
  const n = await cand.count();
  console.log('  「我的」候选数=', n);
  if (n > 0) await cand.last().click({ timeout: 8000 });
});
const mineInfo = await page.evaluate(() => document.body.innerText.slice(0, 400).replace(/\s+/g, ' '));
console.log('  [mine text]', mineInfo);

await visit('cart', async () => {
  const cand = page.getByText('购物车', { exact: false });
  const n = await cand.count();
  console.log('  「购物车」候选数=', n);
  if (n > 0) await cand.first().click({ timeout: 8000 });
});
const cartInfo = await page.evaluate(() => document.body.innerText.slice(0, 400).replace(/\s+/g, ' '));
console.log('  [cart text]', cartInfo);

console.log('=== [总计] pageerror=' + pageErrors.length + ' 写请求=' + writes.length + ' ===');
pageErrors.forEach((e) => console.log('  !! ' + e.slice(0, 400)));
console.log('=== [失败请求] ===');
[...new Set(failed)].slice(0, 20).forEach((f) => console.log('  x ' + f));
console.log('=== [CORS/网络 error 日志] ===');
consoleAll.filter((l) => l.indexOf('[DomainCloud]') >= 0).slice(-20).forEach((l) => console.log('  ' + l.slice(0, 260)));

await browser.close();
