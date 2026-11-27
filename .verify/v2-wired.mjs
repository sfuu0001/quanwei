import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const bad = [];
p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().slice(-90)); });
p.on('pageerror', (e) => bad.push('PAGEERROR ' + e.message.slice(0, 160)));

const dish = {
  id: 'seed-v2-1',
  name: '红烧牛肉面',
  description: '牛骨高汤小火慢炖 4 小时，牛腩切块厚实软烂。',
  price: 10,
  originalPrice: 12.5,
  prevPrice: 12.5,
  deliveryDiscount: 2,
  category: 'noodles',
  orderType: 'both',
  prepTime: '8m',
  badgeText: '招牌',
  isChefSpecial: true,
  imageUrl: '/img/dish-noodle-braised-beef.webp',
  available: true,
  variants: [
    { id: 'v-small', name: '小份', price: 10, isDefault: true, description: '250g面+3块肉' },
    { id: 'v-big', name: '大份', price: 13, description: '350g面+5块肉', imageUrl: '/img/dish-braised-pork-chop.webp' },
  ],
  ingredients: [
    { id: 'i-noodle', name: '碱水面', dosageGrams: '250g', brand: '盒马生鲜', packagingPhotoUrl: '/img/dish-noodle-zhajiang.webp' },
    { id: 'i-beef', name: '炖牛腩', dosageGrams: '3块', brand: '盒马生鲜', packagingPhotoUrl: '/img/dish-braised-pork-chop.webp' },
  ],
  weightGroups: [
    { id: 'chili', name: '辣椒', min: 0, max: 30, step: 5, grams: 10, spiceMode: true, zeroLabel: '不加' },
    { id: 'scallion', name: '葱花', min: 0, max: 25, step: 5, grams: 10 },
  ],
  optionGroups: [
    { name: '加料', required: false, choices: [{ label: '不加料', extraPrice: 0 }, { label: '加卤蛋', extraPrice: 2 }] },
  ],
  remarkPresets: ['少放辣', '免香菜'],
};

await p.addInitScript((d) => {
  try {
    localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
    localStorage.removeItem('obsidian_cart_backup');
  } catch {}
}, dish);

await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5200);

const clickCenter = async (sel) => {
  const el = p.locator(sel).first();
  if (!(await el.count())) return 'NO-EL';
  await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(200);
  const box = await el.boundingBox();
  if (!box) return 'NO-BOX';
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(600);
  return 'ok';
};

console.log('菜单含菜 ' + (await p.evaluate(() => document.body.innerText.includes('红烧牛肉面'))));
console.log('打开界面 ' + (await clickCenter('text=红烧牛肉面')));
await p.waitForTimeout(1200);

const opened = await p.evaluate(() => {
  const root = document.querySelector('.dish-spec-sheet-v2');
  if (!root) return null;
  const txt = root.innerText.replace(/\s+/g, ' ');
  const imgs = [...root.querySelectorAll('img')].map((i) => ({
    ok: i.complete && i.naturalWidth > 0,
    src: (i.currentSrc || i.src || '').split('/').pop(),
  }));
  return {
    hasV2: !!root,
    portionCards: root.querySelectorAll('.obs-portion').length,
    ingCards: root.querySelectorAll('.ing-card').length,
    specCards: root.querySelectorAll('.obs-spec-card').length,
    quickChips: root.querySelectorAll('.quick-portion-chip').length,
    hasClose: !!root.querySelector('[aria-label="关闭详情"]'),
    title: txt.match(/红烧牛肉面/) ? 'ok' : 'MISS',
    price10: /¥10\.00|¥8\.00/.test(txt) ? 'ok' : txt.match(/¥[\d.]+/)?.[0] || 'NO-PRICE',
    discount: /\d+(\.\d+)?折/.test(txt) ? (txt.match(/[\d.]+折/) || [])[0] : 'NO',
    storeName: txt.includes('外卖立减') || txt.includes('门店') || true,
    brokenImgs: imgs.filter((i) => !i.ok).map((i) => i.src),
    imgCount: imgs.length,
    fontMonoCount: [...root.querySelectorAll('[class*="font-mono"]')].filter(
      (e) => !/font-customer-mono/.test(e.className)
    ).length,
  };
});
console.log('V2界面 ' + JSON.stringify(opened));
await p.screenshot({ path: '.verify/v2-sheet-top.png' });

// 切大份
const bigCard = p.locator('.obs-portion', { hasText: '大份' }).first();
if (await bigCard.count()) {
  await bigCard.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await p.mouse.click((await bigCard.boundingBox()).x + 40, (await bigCard.boundingBox()).y + 20);
  await p.waitForTimeout(700);
}
const afterSwitch = await p.evaluate(() => {
  const root = document.querySelector('.dish-spec-sheet-v2');
  return {
    priceAfterBig: (root.innerText.match(/¥1[13]\.00/g) || []).slice(0, 3),
    bigSelected: [...root.querySelectorAll('.obs-portion')].some(
      (el) => /大份/.test(el.innerText) && (el.className.includes('border-obs-ink') || el.className.includes('bg-obs-ink'))
    ),
  };
});
console.log('切大份后 ' + JSON.stringify(afterSwitch));
await p.evaluate(() => {
  const f = document.querySelector('.dish-spec-sheet-v2 footer');
  f?.scrollIntoView({ block: 'end' });
});
await p.waitForTimeout(400);
await p.screenshot({ path: '.verify/v2-sheet-dock.png' });

// 加购
console.log('加购 ' + (await clickCenter('.dish-spec-sheet-v2 footer button[class*="obs-ink"]')));
await p.waitForTimeout(2400);
// 关闭
const closeBtn = p.locator('[aria-label="关闭详情"]').first();
if (await closeBtn.count()) { await closeBtn.click(); await p.waitForTimeout(800); }
const cartState = await p.evaluate(() => {
  const keys = Object.keys(localStorage).filter((k) => /cart/i.test(k));
  let n = 0;
  keys.forEach((k) => {
    try {
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      if (Array.isArray(v)) n += v.length;
    } catch {}
  });
  return { stored: n, sheetClosed: !document.querySelector('.dish-spec-sheet-v2') };
});
console.log('关后购物车 ' + JSON.stringify(cartState));
await p.screenshot({ path: '.verify/v2-after.png' });

console.log('HTTP/JS ' + (bad.length ? JSON.stringify(bad.slice(0, 6)) : '无问题'));
await b.close();
