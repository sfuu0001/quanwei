import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const bad = [];
p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
p.on('pageerror', (e) => bad.push('PAGEERROR ' + e.message));

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(2500);

// ---- 字体归属 ----
const fonts = await p.evaluate(() => {
  const fam = (el) => (el ? getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '') : 'NOT-FOUND');
  const byId = (id) => fam(document.getElementById(id));
  const byText = (txt) => {
    const hit = [...document.querySelectorAll('.dish-spec-sheet *')].find(
      (el) => el.children.length === 0 && (el.textContent || '').trim() === txt,
    );
    return fam(hit);
  };
  return {
    '标题': byId('dish-title-section'),
    '现价': byId('obs-unit-price'),
    '原价': byId('obs-orig-price'),
    '8折标签': byId('obs-discount-tag'),
    '角标1/2': byId('obs-counter'),
    '合计': byId('obs-total'),
    '数量': byId('obs-qty'),
    '克重徽章': fam(document.querySelector('.obs-ing-qty')),
    '份量加价+¥3': byText('+¥3'),
    '菜品原价行': byId('bd-orig-total'),
    '正文描述': fam(document.querySelector('[id="dish-title-section"]')?.parentElement),
  };
});
console.log('字体归属 ' + JSON.stringify(fonts, null, 0));

// ---- 图片 ----
const imgs = await p.evaluate(() =>
  [...document.querySelectorAll('.dish-spec-sheet img')].map((i) => {
    const src = i.getAttribute('src') || '';
    return { src, ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth };
  }));
console.log('图片 ' + imgs.length + ' 张，失败 ' + imgs.filter((i) => !i.ok).length);
imgs.filter((i) => !i.ok).forEach((i) => console.log('  失败 ' + i.src));

// ---- 优惠券页签 ----
await p.evaluate(() => document.getElementById('open-promo-btn').click());
await p.waitForTimeout(600);
const tabBtns = p.locator('#panel-activities').locator('..').locator('button');
const n = await tabBtns.count();
console.log('页签按钮 ' + n);
if (n > 1) {
  await tabBtns.nth(1).click();
  await p.waitForTimeout(600);
}
const coupon = await p.evaluate(() => {
  const el = document.getElementById('panel-coupons');
  const cs = getComputedStyle(el);
  return {
    visible: !el.classList.contains('hidden') && cs.display !== 'none',
    cards: el.children.length,
    text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90),
    btn: [...el.querySelectorAll('button')].length,
  };
});
console.log('优惠券面板 ' + JSON.stringify(coupon));
await p.screenshot({ path: '.verify/sheet-v2-coupon.png' });

// ---- 关闭按钮 / Esc ----
await p.evaluate(() => document.getElementById('close-promo-btn').click());
await p.waitForTimeout(400);
console.log('弹窗关闭 ' + await p.evaluate(() => document.getElementById('promo-modal').classList.contains('hidden')));

console.log('HTTP/JS 问题 ' + (bad.length ? JSON.stringify(bad.slice(0, 6)) : '无'));
await b.close();
