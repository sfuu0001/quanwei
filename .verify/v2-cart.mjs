import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 140)));

const dish = {
  id: 'seed-v2-1', name: '红烧牛肉面', description: '牛骨高汤小火慢炖 4 小时。',
  price: 10, originalPrice: 12.5, prevPrice: 12.5, deliveryDiscount: 2,
  category: 'noodles', orderType: 'both', prepTime: '8m', badgeText: '招牌',
  imageUrl: '/img/dish-noodle-braised-beef.webp', available: true,
  variants: [
    { id: 'v-small', name: '小份', price: 10, isDefault: true, description: '250g面+3块肉' },
    { id: 'v-big', name: '大份', price: 13, description: '350g面+5块肉' },
  ],
  ingredients: [
    { id: 'i-noodle', name: '碱水面', dosageGrams: '250g', brand: '盒马生鲜', packagingPhotoUrl: '/img/dish-noodle-zhajiang.webp' },
  ],
  weightGroups: [{ id: 'chili', name: '辣椒', min: 0, max: 30, step: 5, grams: 10, spiceMode: true }],
};

await p.addInitScript((d) => {
  try {
    localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
    localStorage.removeItem('obsidian_cart_backup');
  } catch {}
}, dish);

await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5200);

// 打开详情
const el = p.locator('text=红烧牛肉面').first();
await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
await p.mouse.click((await el.boundingBox()).x + 60, (await el.boundingBox()).y + 20);
await p.waitForTimeout(1200);

// 加购（小份默认）
const addBtn = p.locator('.dish-spec-sheet-v2 footer button', { hasText: '加入购物车' }).first();
console.log('加购按钮存在 ' + (await addBtn.count()));
await addBtn.evaluate((n) => n.scrollIntoView({ block: 'center' }));
await p.waitForTimeout(300);
await addBtn.click();
await p.waitForTimeout(2600);
const toast = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/已加入[^ ]{0,30}/)?.[0] || 'NO-TOAST');
console.log('toast ' + toast);

// 关闭详情，看宿主购物车条
await p.locator('[aria-label="关闭详情"]').first().click();
await p.waitForTimeout(900);
const bar = await p.evaluate(() => {
  const txt = document.body.innerText.replace(/\s+/g, ' ');
  const badges = [...document.querySelectorAll('span,div')]
    .map((e) => (e.textContent || '').trim())
    .filter((t) => /^\d+$/.test(t) && Number(t) > 0 && Number(t) < 50);
  return {
    hasCartBar: /¥\d+\.\d{2}/.test(txt),
    badges: [...new Set(badges)].slice(0, 8),
    sample: txt.match(/(购物车|结算|去结算)[^ ]{0,20}/g)?.slice(0, 3) || [],
  };
});
console.log('宿主购物车条 ' + JSON.stringify(bar));
await p.screenshot({ path: '.verify/v2-cart-badge.png' });

// 点购物车条进结算页验证条目
const cartEntry = p.locator('text=去结算').first();
if (await cartEntry.count()) {
  await cartEntry.click({ force: true });
  await p.waitForTimeout(1200);
  const items = await p.evaluate(() =>
    (document.body.innerText.replace(/\s+/g, ' ').match(/红烧牛肉面[^ ]{0,50}/g) || []).slice(0, 4)
  );
  console.log('结算页条目 ' + JSON.stringify(items));
  await p.screenshot({ path: '.verify/v2-cart-page.png' });
}
console.log('JS错误 ' + (errs.length ? JSON.stringify(errs.slice(0, 4)) : '无'));
await b.close();
