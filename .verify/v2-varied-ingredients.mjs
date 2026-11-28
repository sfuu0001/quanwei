// 份量独立配料变体端到端实测：商家端 CRUD → 落库 → 食客端切份量展示独立配料清单
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));

const DISH = '配料变体测试面';
const dish = {
  id: 'seed-var-1',
  name: DISH,
  description: '份量独立配料变体验证用菜品。',
  price: 10, originalPrice: 12.5, prevPrice: 12.5,
  category: 'noodles', orderType: 'both', prepTime: '8m',
  imageUrl: '/img/dish-noodle-braised-beef.webp',
  available: true,
  variants: [
    { id: 'v-small', name: '小份', price: 10, isDefault: true },
    { id: 'v-big', name: '大份', price: 13 },
  ],
  ingredients: [
    { id: 'i-noodle', name: '碱水面', dosageGrams: '250g', brand: '盒马生鲜' },
    { id: 'i-beef', name: '炖牛腩', dosageGrams: '3块', brand: '盒马生鲜' },
  ],
};
const SESSION = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '本地演示店长', role: 'manager', roleTitle: '店长',
  permissions: ['menu:status_toggle', 'menu:price_edit', 'staff:manage_members'],
  hardwareHash: 'local-preview', deviceFingerprint: 'local-preview', loginAt: new Date().toISOString()
};

await p.addInitScript(({ d, s }) => {
  try {
    localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
    localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
    localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('menu'));
  } catch {}
}, { d: dish, s: SESSION });

await p.goto('http://127.0.0.1:4173/merchant', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5500);

// —— 打开菜品编辑弹窗 → 规格变体矩阵页签 ——
await p.evaluate((name) => {
  const el = [...document.querySelectorAll('*')].find(
    (n) => n.childElementCount === 0 && (n.textContent || '').includes(name)
  );
  let card = el;
  for (let i = 0; i < 8 && card?.parentElement; i++) {
    card = card.parentElement;
    const btn = [...(card.querySelectorAll('button') || [])].find(
      (x) => (x.textContent || '').trim() === '编辑'
    );
    if (btn) { btn.click(); return; }
  }
}, DISH);
await p.waitForTimeout(1800);
const varTab = p.locator('button', { hasText: '规格变体矩阵' }).first();
if (await varTab.count()) { await varTab.click({ force: true }); await p.waitForTimeout(700); }
const section = p.locator('text=份量独立配料变体').first();
console.log('独立配料区存在 ' + ((await section.count()) > 0 ? 'OK' : 'MISS'));
await section.evaluate((n) => n.scrollIntoView({ block: 'start' }));
await p.waitForTimeout(400);
await p.screenshot({ path: '.verify/m-var-cards.png' });

// —— 大份卡操作：覆盖用量 350g + 排除炖牛腩 + 新增专属配料 ——
// 每个份量卡是独立的白卡；用「大份」文本定位卡片容器，卡片内操作
const bigCardOp = await p.evaluate(() => {
  // 找包含「大份」的份量独立配料卡（白卡含“新增该份量专属配料”按钮）
  const cards = [...document.querySelectorAll('div')].filter(
    (d) => d.querySelector('button') &&
      [...d.querySelectorAll('button')].some((x) => (x.textContent || '').includes('新增该份量专属配料')) &&
      (d.innerText || '').includes('大份') &&
      (d.innerText || '').includes('碱水面')
  );
  if (cards.length === 0) return 'no-card';
  const card = cards[cards.length - 1]; // 最内层匹配卡
  // 1) 碱水面行：用量覆盖输入框（title 含 碱水面）填 350g
  const overrideInput = [...card.querySelectorAll('input')].find(
    (i) => (i.title || '').includes('大份') && (i.title || '').includes('碱水面')
  );
  if (!overrideInput) return 'no-override-input';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(overrideInput, '350g');
  overrideInput.dispatchEvent(new Event('input', { bubbles: true }));
  // 2) 排除炖牛腩：点击炖牛腩行的排除按钮
  const beefRow = [...card.querySelectorAll('div')].find(
    (d) => d.querySelector('input') && (d.innerText || '').includes('炖牛腩') &&
      [...d.querySelectorAll('button')].some((x) => (x.title || '').includes('排除'))
  );
  if (!beefRow) return 'no-beef-row';
  const excludeBtn = [...beefRow.querySelectorAll('button')].find(
    (x) => (x.title || '').includes('排除')
  );
  excludeBtn.click();
  return 'ok';
});
console.log('大份卡操作 ' + bigCardOp);
await p.waitForTimeout(400);

// 新增专属配料：在大份卡内点「+ 新增该份量专属配料」→ 填名称/用量/品牌
const extraOp = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('div')].filter(
    (d) => (d.innerText || '').includes('大份') && (d.innerText || '').includes('新增该份量专属配料') &&
      (d.innerText || '').includes('碱水面')
  );
  const card = cards[cards.length - 1];
  if (!card) return 'no-card';
  const addBtn = [...card.querySelectorAll('button')].find(
    (x) => (x.textContent || '').includes('新增该份量专属配料')
  );
  addBtn.click();
  return 'ok';
});
await p.waitForTimeout(400);
const extraFill = await p.evaluate(() => {
  const cards = [...document.querySelectorAll('div')].filter(
    (d) => (d.innerText || '').includes('大份') && (d.innerText || '').includes('新增该份量专属配料')
  );
  const card = cards[cards.length - 1];
  if (!card) return 'no-card';
  const greenRows = [...card.querySelectorAll('div')].filter(
    (d) => [...d.querySelectorAll('span')].some((s) => s.textContent === '专属')
  );
  const row = greenRows[greenRows.length - 1];
  if (!row) return 'no-extra-row';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const inputs = [...row.querySelectorAll('input')];
  const [nameI, qtyI, brandI] = inputs;
  const set = (el, v) => { setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  set(nameI, '溏心蛋'); set(qtyI, '1个'); set(brandI, '士林夜市');
  return 'ok';
});
console.log('专属配料填写 ' + extraFill);
await section.evaluate((n) => n.scrollIntoView({ block: 'start' }));
await p.waitForTimeout(300);
await p.screenshot({ path: '.verify/m-var-filled.png' });

// —— 保存 → 断言落库 ——
await p.locator('button', { hasText: '保存并全网同步至餐车前台' }).first().click();
await p.waitForTimeout(1600);
const stored = await p.evaluate(() => {
  const dishes = JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]');
  const d = dishes.find((x) => x.id === 'seed-var-1');
  const big = d?.variants?.find((v) => v.name === '大份');
  return {
    override: big?.ingredientOverrides || 'MISS',
    excluded: big?.excludedIngredientIds || 'MISS',
    extra: big?.extraIngredients?.[0]
      ? `${big.extraIngredients[0].name}|${big.extraIngredients[0].dosageGrams}|${big.extraIngredients[0].brand}`
      : 'MISS',
  };
});
console.log('落库断言 ' + JSON.stringify(stored));

// —— 食客端：切份量验证独立配料清单 ——
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]'));
await p.setViewportSize({ width: 390, height: 844 });
await p.evaluate((ds) => {
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify(ds));
  localStorage.setItem('obsidian_merchant_auth', '');
}, saved);
await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5200);
const el = p.locator(`text=${DISH}`).first();
await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
const bb = await el.boundingBox();
await p.mouse.click(bb.x + 60, bb.y + 20);
await p.waitForTimeout(1400);

const smallCards = await p.evaluate(() =>
  [...document.querySelectorAll('.dish-spec-sheet-v2 .ing-card')].map(
    (c) => c.innerText.replace(/\s+/g, ' ').trim().slice(0, 24)
  )
);
console.log('小份配料卡 ' + JSON.stringify(smallCards));

// 切大份
const bigCard = p.locator('.obs-portion', { hasText: '大份' }).first();
await bigCard.evaluate((n) => n.scrollIntoView({ block: 'center' }));
const bb2 = await bigCard.boundingBox();
await p.mouse.click(bb2.x + 40, bb2.y + 20);
await p.waitForTimeout(800);
const bigCards = await p.evaluate(() =>
  [...document.querySelectorAll('.dish-spec-sheet-v2 .ing-card')].map(
    (c) => c.innerText.replace(/\s+/g, ' ').trim().slice(0, 24)
  )
);
console.log('大份配料卡 ' + JSON.stringify(bigCards));
await p.evaluate(() => document.getElementById('portion-ingredients-section')?.scrollIntoView({ block: 'start' }));
await p.waitForTimeout(500);
await p.screenshot({ path: '.verify/cust-var-ingredients.png' });
console.log('JS错误 ' + (errs.length ? JSON.stringify(errs.slice(0, 4)) : '无'));
await b.close();
