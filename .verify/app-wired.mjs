import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const bad = [];
p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace('http://127.0.0.1:4173', '')); });
p.on('pageerror', (e) => bad.push('PAGEERROR ' + e.message.slice(0, 160)));

const dish = {
  id: 'seed-wired-1',
  name: '红烧牛肉面',
  enName: 'BRAISED BEEF NOODLE',
  description: '牛骨高汤小火慢炖 4 小时，牛腩切块厚实软烂。',
  price: 10,
  originalPrice: 12.5,
  prevPrice: 12.5,
  category: 'noodles',
  orderType: 'both',
  typeTag: '堂食',
  prepTime: '8m',
  badgeText: '招牌',
  imageUrl: '/img/dish-noodle-braised-beef.webp',
  available: true,
  badges: [],
  variants: [
    { id: 'v-small', name: '小份', price: 10, isDefault: true, description: '250g面+3块肉' },
    { id: 'v-big', name: '大份', price: 13, description: '350g面+5块肉' },
  ],
  ingredients: [
    { id: 'i-noodle', name: '碱水面', dosageGrams: '250g', brand: '盒马生鲜', origin: '', productionDate: '', shelfLife: '', freezerLocation: '', barcode: '', packagingPhotoUrl: '/img/dish-noodle-zhajiang.webp' },
    { id: 'i-beef', name: '炖牛腩', dosageGrams: '3块', brand: '盒马生鲜', origin: '', productionDate: '', shelfLife: '', freezerLocation: '', barcode: '', packagingPhotoUrl: '/img/dish-braised-pork-chop.webp' },
  ],
  weightGroups: [
    { id: 'chili', name: '辣椒', min: 0, max: 30, step: 5, grams: 10, spiceMode: true },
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
  await p.waitForTimeout(500);
  return 'ok';
};

console.log('菜单含菜 ' + await p.evaluate(() => document.body.innerText.includes('红烧牛肉面')));
console.log('打开界面 ' + await clickCenter('text=红烧牛肉面'));
const opened = await p.evaluate(() => {
  const el = document.querySelector('.dish-spec-sheet');
  if (!el) return null;
  return {
    unit: document.getElementById('obs-unit-price')?.textContent?.trim(),
    total: document.getElementById('obs-total')?.textContent?.trim(),
    portions: document.querySelectorAll('.obs-portion').length,
    ings: document.querySelectorAll('.ing-card').length,
    weights: document.querySelectorAll('.obs-spec-card').length,
    options: document.querySelectorAll('.obs-option-chip').length,
    remarks: document.querySelectorAll('.obs-remark-chip').length,
    dockHidden: getComputedStyle(document.getElementById('quick-portion-dock')).display === 'none',
  };
});
console.log('界面数据 ' + JSON.stringify(opened));
await p.screenshot({ path: '.verify/app-wired-sheet.png' });

// 切大份 + 加卤蛋 → 加购
console.log('切大份 ' + await clickCenter('.obs-portion[data-label="大份"]'));
console.log('加卤蛋 ' + await clickCenter('.obs-option-chip[data-label="加卤蛋"]'));
const before = await p.evaluate(() => document.getElementById('obs-total')?.textContent?.trim());
console.log('加购前合计 ' + before);
console.log('加购 ' + await clickCenter('#obs-add-cart-btn'));
await p.waitForTimeout(2200);

// 关闭界面看购物车角标
await p.keyboard.press('Escape');
await p.waitForTimeout(800);
const stored = await p.evaluate(() => {
  const keys = Object.keys(localStorage).filter((k) => /cart/i.test(k));
  return keys.map((k) => {
    try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return { k, n: Array.isArray(v) ? v.length : typeof v }; }
    catch { return { k, n: 'raw' }; }
  });
});
console.log('购物车存储 ' + JSON.stringify(stored));
const cart = await p.evaluate(() => {
  const txt = document.body.innerText;
  const m = txt.match(/购物车|餐车/g);
  const badge = [...document.querySelectorAll('[class*="badge"],[class*="count"]')].map((e) => e.textContent?.trim()).filter((t) => t && /^\d+$/.test(t));
  return { hasSheet: !!document.querySelector('.dish-spec-sheet'), badges: badge.slice(0, 6), sample: txt.replace(/\s+/g, ' ').match(/已加入[^。]{0,40}/)?.[0] || '' };
});
console.log('关后 ' + JSON.stringify(cart));
const btns = await p.evaluate(() => [...document.querySelectorAll('button, [role="button"]')]
  .map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 14))
  .filter((t) => /购物车|结算|餐车/.test(t)).slice(0, 8));
console.log('车入口 ' + JSON.stringify(btns));
for (const label of ['去结算', '购物车']) {
  const el = p.getByText(label, { exact: false }).first();
  if (await el.count()) {
    await el.click({ force: true });
    await p.waitForTimeout(900);
    const items = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/红烧牛肉面[^ ]{0,60}/g)?.slice(0, 4) || []);
    console.log('车内容(' + label + ') ' + JSON.stringify(items));
    await p.screenshot({ path: '.verify/app-wired-cart.png' });
    break;
  }
}
await p.screenshot({ path: '.verify/app-wired-after.png' });
console.log('HTTP/JS ' + (bad.length ? JSON.stringify(bad.slice(0, 5)) : '无问题'));
await b.close();
