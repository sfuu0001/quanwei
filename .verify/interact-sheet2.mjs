import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(2200);

const snap = () => p.evaluate(() => ({
  unit: document.getElementById('obs-unit-price')?.textContent?.trim(),
  orig: document.getElementById('obs-orig-price')?.textContent?.trim(),
  total: document.getElementById('obs-total')?.textContent?.trim(),
  ing: document.getElementById('ing-portion-name')?.textContent?.trim(),
  ingNoodle: document.getElementById('ing-noodles-qty')?.textContent?.trim(),
  ingBeef: document.getElementById('ing-beef-qty')?.textContent?.trim(),
  extra: document.getElementById('bd-extra-total')?.textContent?.trim(),
  saved: document.getElementById('obs-saved-inline')?.textContent?.trim(),
  cart: document.getElementById('obs-add-cart-label')?.textContent?.trim(),
}));

// 把目标滚到视口中央，避开吸底栏遮挡
const clickCenter = async (sel) => {
  const el = p.locator(sel).first();
  await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(250);
  const box = await el.boundingBox();
  if (!box) return 'NO-BOX';
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(500);
  return 'ok';
};

console.log('初始      ' + JSON.stringify(await snap()));

// ---- 份量：大份 ----
console.log('点大份 -> ' + await clickCenter('.obs-portion[data-label="大份"]'));
console.log('大份后    ' + JSON.stringify(await snap()));
await p.screenshot({ path: '.verify/sheet-v2-p2.png' });

// ---- 份量：快捷芯片 霸王碗 ----
console.log('点霸王碗 -> ' + await clickCenter('.quick-portion-chip[data-label="霸王碗"]'));
console.log('霸王碗后  ' + JSON.stringify(await snap()));

// ---- 多选 ----
console.log('点多选 -> ' + await clickCenter('#quick-multi-toggle'));
console.log('多点小份 -> ' + await clickCenter('.obs-portion[data-label="小份"]'));
console.log('多选后    ' + JSON.stringify(await snap()));
console.log('关闭多选 -> ' + await clickCenter('#quick-multi-toggle'));
console.log('关闭后    ' + JSON.stringify(await snap()));

// ---- 佐料克重滑杆 ----
console.log('点葱花卡 -> ' + await clickCenter('.obs-spec-card[data-name="葱花"]'));
const dd = await p.evaluate(() => {
  const d = document.getElementById('spec-dropdown');
  const s = document.getElementById('spec-slider');
  const bars = document.getElementById('spec-tree-bars');
  return {
    hidden: d.classList.contains('hidden'),
    title: document.getElementById('spec-dropdown-title')?.textContent?.trim(),
    val: document.getElementById('spec-dropdown-val')?.textContent?.trim(),
    slider: s ? { min: s.min, max: s.max, value: s.value, h: Math.round(s.getBoundingClientRect().height) } : null,
    bars: bars ? bars.children.length : 0,
  };
});
console.log('克重下拉  ' + JSON.stringify(dd));
await p.screenshot({ path: '.verify/sheet-v2-slider.png' });

// 拖动滑杆到 70%
const sl = p.locator('#spec-slider');
const box = await sl.boundingBox();
if (box) {
  await p.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 12 });
  await p.mouse.up();
  await p.waitForTimeout(600);
}
console.log('拖动后    ' + JSON.stringify(await p.evaluate(() => ({
  val: document.getElementById('spec-dropdown-val')?.textContent?.trim(),
  badge: document.querySelector('.obs-spec-card[data-name="葱花"] .obs-grams')?.textContent?.trim(),
}))));
await p.screenshot({ path: '.verify/sheet-v2-slider2.png' });

// ---- 数量 + ----
console.log('点+ -> ' + await clickCenter('#obs-plus'));
console.log('数量后    ' + JSON.stringify(await snap()));

// ---- 活动弹窗溢出诊断 ----
await p.evaluate(() => document.getElementById('open-promo-btn').click());
await p.waitForTimeout(700);
const pm = await p.evaluate(() => {
  const m = document.getElementById('promo-modal');
  const panel = m.firstElementChild;
  const r = panel.getBoundingClientRect();
  return {
    viewportH: window.innerHeight,
    panelTop: Math.round(r.top), panelBottom: Math.round(r.bottom),
    panelH: Math.round(r.height), scrollH: panel.scrollHeight,
    overflowY: getComputedStyle(panel).overflowY,
    maxH: getComputedStyle(panel).maxHeight,
    clipped: Math.round(panel.scrollHeight - r.height),
    lastBtn: panel.querySelector('button:last-of-type')?.textContent?.trim().slice(0, 12),
  };
});
console.log('活动弹窗  ' + JSON.stringify(pm));

if (errs.length) console.log('错误:\n' + errs.slice(0, 6).join('\n'));
else console.log('无 JS 错误');
await b.close();
