import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 160)); });

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(2200);

const read = () => p.evaluate(() => ({
  unit: document.getElementById('obs-unit-price')?.textContent?.trim(),
  orig: document.getElementById('obs-orig-price')?.textContent?.trim(),
  total: document.getElementById('obs-total')?.textContent?.trim(),
  qty: document.getElementById('obs-qty')?.textContent?.trim(),
  portion: document.getElementById('ing-portion-name')?.textContent?.trim(),
  bdOrig: document.getElementById('bd-orig-total')?.textContent?.trim(),
  bdExtra: document.getElementById('bd-extra-total')?.textContent?.trim(),
  bdSaved: document.getElementById('bd-discount-saved')?.textContent?.trim(),
  bdFinal: document.getElementById('bd-final-total')?.textContent?.trim(),
}));

console.log('初始: ' + JSON.stringify(await read()));

// ---- 1. 份量切换（点第 4 张大份卡）----
const portionCards = p.locator('#portion-track > *');
console.log('份量卡片数 ' + await portionCards.count());
await portionCards.nth(2).click({ force: true });
await p.waitForTimeout(600);
console.log('点第3张份量后: ' + JSON.stringify(await read()));
await p.screenshot({ path: '.verify/sheet-v2-portion.png' });

// ---- 2. 明细抽屉 ----
await p.click('#toggle-breakdown-btn', { force: true });
await p.waitForTimeout(800);
const bdOpen = await p.evaluate(() => {
  const el = document.getElementById('breakdown-sheet');
  if (!el) return 'NOT-FOUND';
  const cs = getComputedStyle(el);
  return { h: Math.round(el.getBoundingClientRect().height), transform: cs.transform.slice(0, 40), opacity: cs.opacity };
});
console.log('明细抽屉: ' + JSON.stringify(bdOpen));
console.log('明细内容: ' + JSON.stringify(await read()));
await p.screenshot({ path: '.verify/sheet-v2-breakdown.png' });
await p.click('#close-breakdown-btn', { force: true });
await p.waitForTimeout(500);

// ---- 3. 活动弹窗 ----
await p.click('#open-promo-btn', { force: true });
await p.waitForTimeout(800);
const promoOpen = await p.evaluate(() => {
  const el = document.getElementById('promo-modal');
  if (!el) return 'NOT-FOUND';
  const r = el.getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), opacity: getComputedStyle(el).opacity };
});
console.log('活动弹窗: ' + JSON.stringify(promoOpen));
await p.screenshot({ path: '.verify/sheet-v2-promo.png' });
await p.click('#close-promo-btn', { force: true });
await p.waitForTimeout(500);

// ---- 4. 克重滑杆 ----
await p.evaluate(() => { const el = document.querySelector('.dish-spec-sheet'); if (el) el.scrollTop = 700; });
await p.waitForTimeout(300);
const dd = p.locator('#spec-dropdown').first();
if (await dd.count()) {
  await dd.click({ force: true });
  await p.waitForTimeout(700);
  const st = await p.evaluate(() => {
    const s = document.getElementById('spec-slider');
    const bars = document.getElementById('spec-tree-bars');
    return { slider: !!s, bars: bars ? bars.children.length : 0, h: s ? Math.round(s.getBoundingClientRect().height) : 0 };
  });
  console.log('克重滑杆: ' + JSON.stringify(st));
  await p.screenshot({ path: '.verify/sheet-v2-slider.png' });
  await p.click('#spec-close-btn', { force: true }).catch(() => {});
  await p.waitForTimeout(400);
}

// ---- 5. 加购 ----
await p.click('#obs-add-cart-btn', { force: true });
await p.waitForTimeout(700);
const toast = await p.evaluate(() => {
  const t = document.getElementById('obs-cart-toast');
  if (!t) return 'NOT-FOUND';
  return { text: t.textContent?.trim().slice(0, 30), opacity: getComputedStyle(t).opacity };
});
console.log('加购提示: ' + JSON.stringify(toast));
await p.screenshot({ path: '.verify/sheet-v2-addcart.png' });

// ---- 6. 字体归属：份量加价 / 角标 / 明细数字 ----
const fonts = await p.evaluate(() => {
  const find = (txt) => {
    const all = [...document.querySelectorAll('.dish-spec-sheet *')];
    const hit = all.find((el) => el.children.length === 0 && (el.textContent || '').trim() === txt);
    return hit ? getComputedStyle(hit).fontFamily.split(',')[0].replace(/"/g, '') : 'NOT-FOUND';
  };
  const byId = (id) => {
    const el = document.getElementById(id);
    return el ? getComputedStyle(el).fontFamily.split(',')[0].replace(/"/g, '') : 'NOT-FOUND';
  };
  return {
    portionDelta: find('+¥3'),
    counter: byId('obs-counter'),
    unitPrice: byId('obs-unit-price'),
    discount: byId('obs-discount-tag'),
    qty: byId('obs-qty'),
    total: byId('obs-total'),
    title: document.querySelector('#dish-title-section') ? getComputedStyle(document.querySelector('#dish-title-section')).fontFamily.split(',')[0].replace(/"/g, '') : 'NF',
  };
});
console.log('字体归属: ' + JSON.stringify(fonts));

if (errs.length) console.log('错误:\n' + errs.slice(0, 8).join('\n'));
else console.log('无 JS 错误');
await b.close();
