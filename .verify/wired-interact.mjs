import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const logs = [];
p.on('console', (m) => logs.push(m.text()));
p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(2200);

const snap = () => p.evaluate(() => ({
  unit: document.getElementById('obs-unit-price')?.textContent?.trim(),
  orig: document.getElementById('obs-orig-price')?.textContent?.trim(),
  tag: document.getElementById('obs-discount-tag')?.textContent?.trim(),
  total: document.getElementById('obs-total')?.textContent?.trim(),
  saved: document.getElementById('obs-saved-inline')?.textContent?.trim(),
  bdOrig: document.getElementById('bd-orig-total')?.textContent?.trim(),
  bdExtra: document.getElementById('bd-extra-total')?.textContent?.trim(),
  bdOpt: document.getElementById('bd-option-total')?.textContent?.trim(),
  bdSaved: document.getElementById('bd-discount-saved')?.textContent?.trim(),
  bdFinal: document.getElementById('bd-final-total')?.textContent?.trim(),
  portionPill: document.getElementById('ing-portion-name')?.textContent?.trim(),
  ingQty: [...document.querySelectorAll('.obs-ing-qty')].map((e) => e.textContent.trim()),
}));

const clickCenter = async (sel) => {
  const el = p.locator(sel).first();
  if (!(await el.count())) return 'NO-EL';
  await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(200);
  const box = await el.boundingBox();
  if (!box) return 'NO-BOX';
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(450);
  return 'ok';
};

console.log('初始      ' + JSON.stringify(await snap()));

console.log('点大份 -> ' + await clickCenter('.obs-portion[data-label="大份"]'));
console.log('大份后    ' + JSON.stringify(await snap()));

console.log('点加牛腩 -> ' + await clickCenter('.obs-option-chip[data-label="加牛腩"]'));
console.log('加料后    ' + JSON.stringify(await snap()));

console.log('点备注免香菜 -> ' + await clickCenter('.obs-remark-chip[data-remark="免香菜"]'));
console.log('点备注少放辣 -> ' + await clickCenter('.obs-remark-chip[data-remark="少放辣"]'));

console.log('点+ -> ' + await clickCenter('#obs-plus'));
console.log('数量后    ' + JSON.stringify(await snap()));

// 打开明细看新增两行
await p.evaluate(() => document.getElementById('toggle-breakdown-btn')?.click());
await p.waitForTimeout(500);
const rows = await p.evaluate(() =>
  [...document.querySelectorAll('#breakdown-sheet .rounded-2xl > div')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
console.log('明细行    ' + JSON.stringify(rows));
await p.screenshot({ path: '.verify/wired-breakdown.png' });
await p.evaluate(() => document.getElementById('close-breakdown-btn')?.click());

// 加购：看控制台回传的载荷
logs.length = 0;
console.log('加购 -> ' + await clickCenter('#obs-add-cart-btn'));
await p.waitForTimeout(1200);
const addLog = logs.filter((l) => l.startsWith('[ADD]'));
console.log('加购载荷  ' + (addLog.length ? addLog.join(' | ') : '（未触发）'));
const toast = await p.evaluate(() => document.getElementById('obs-cart-toast-text')?.textContent?.trim());
console.log('提示文案  ' + toast);

const errs = logs.filter((l) => l.startsWith('PAGEERROR'));
console.log('JS 错误   ' + (errs.length ? errs.join(' | ') : '无'));
await p.screenshot({ path: '.verify/wired-after-add.png' });
await b.close();
