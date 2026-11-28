import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));

const DISH = '审计测试面';

const dish = {
  id: 'seed-audit-1',
  name: DISH,
  description: '商家端编辑能力验证用菜品。',
  price: 10,
  originalPrice: 12.5,
  prevPrice: 12.5,
  category: 'noodles',
  orderType: 'both',
  prepTime: '8m',
  imageUrl: '/img/dish-noodle-braised-beef.webp',
  available: true,
  variants: [
    { id: 'v-small', name: '小份', price: 10, isDefault: true, specRatio: '250g' },
    { id: 'v-big', name: '大份', price: 13, specRatio: '350g' },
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

// —— 打开菜品编辑弹窗：在菜品卡片容器内点「编辑」按钮 ——
const openedVia = await p.evaluate((name) => {
  const el = [...document.querySelectorAll('*')].find(
    (n) => n.childElementCount === 0 && (n.textContent || '').includes(name)
  );
  if (!el) return 'no-dish';
  let card = el;
  for (let i = 0; i < 8 && card.parentElement; i++) {
    card = card.parentElement;
    const btn = [...(card.querySelectorAll('button') || [])].find(
      (b) => (b.textContent || '').trim() === '编辑'
    );
    if (btn) { btn.click(); return 'ok'; }
  }
  return 'no-btn';
}, DISH);
console.log('打开弹窗 ' + openedVia);
await p.waitForTimeout(1800);
console.log(
  '弹窗出现 ' +
    ((await p.locator('text=保存并全网同步至餐车前台').count()) > 0 ? 'OK' : 'MISS')
);

// —— Tab: 食材溯源 SOP → 佐料编辑器空状态截图 ——
const sopTab = p.locator('button', { hasText: '食材溯源 SOP' }).first();
if (await sopTab.count()) { await sopTab.click({ force: true }); await p.waitForTimeout(700); }
const wgEditor = p.locator('text=佐料克重规格').first();
console.log('佐料编辑器存在 ' + (await wgEditor.count()));
const wgEmpty = p.locator('text=尚未配置佐料克重').first();
console.log('空状态提示 ' + (await wgEmpty.count()));
await wgEditor.evaluate((n) => n.scrollIntoView({ block: 'center' }));
await p.waitForTimeout(300);
await p.screenshot({ path: '.verify/m-wg-empty.png' });

// —— 新增佐料 + 填名称 ——
await p.locator('button', { hasText: '新增佐料' }).first().click();
await p.waitForTimeout(400);
const nameInput = p.locator('input[placeholder*="佐料名称"]').first();
await nameInput.fill('辣椒');
const maxInput = p.locator('input[title="最大克重"]').first();
await maxInput.fill('30');
await wgEditor.evaluate((n) => n.scrollIntoView({ block: 'center' }));
await p.screenshot({ path: '.verify/m-wg-filled.png' });

// —— 保存 → 断言 weightGroups 落库 ——
await p.locator('button', { hasText: '保存并全网同步至餐车前台' }).first().click();
await p.waitForTimeout(1600);
const stored1 = await p.evaluate(() => {
  const dishes = JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]');
  const d = dishes.find((x) => x.id === 'seed-audit-1');
  return { wg: d?.weightGroups?.[0]?.name || 'MISS', max: d?.weightGroups?.[0]?.max, spice: d?.weightGroups?.[0]?.spiceMode };
});
console.log('佐料落库 ' + JSON.stringify(stored1));

// —— 重新打开弹窗 → 规格变体矩阵 → 联动矩阵填值 ——
await p.evaluate((name) => {
  const el = [...document.querySelectorAll('*')].find(
    (n) => n.childElementCount === 0 && (n.textContent || '').includes(name)
  );
  let card = el;
  for (let i = 0; i < 8 && card?.parentElement; i++) {
    card = card.parentElement;
    const btn = [...(card.querySelectorAll('button') || [])].find(
      (b) => (b.textContent || '').trim() === '编辑'
    );
    if (btn) { btn.click(); return; }
  }
}, DISH);
await p.waitForTimeout(1800);
const varTab = p.locator('button', { hasText: '规格变体矩阵' }).first();
if (await varTab.count()) { await varTab.click({ force: true }); await p.waitForTimeout(700); }
const matrix = p.locator('text=份量 × 配料用量联动矩阵').first();
console.log('联动矩阵存在 ' + (await matrix.count()));
if (await matrix.count()) {
  await matrix.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(300);
  await p.screenshot({ path: '.verify/m-matrix.png' });
  // 给大份的碱水面填 350g（矩阵第 1 行第 2 列输入框）
  const cell = p.locator('input[title*="大份 · 碱水面"]').first();
  if (await cell.count()) {
    await cell.fill('350g');
    await p.waitForTimeout(200);
    await p.screenshot({ path: '.verify/m-matrix-filled.png' });
  } else {
    console.log('FAIL 找不到大份·碱水面格子');
  }
  await p.locator('button', { hasText: '保存并全网同步至餐车前台' }).first().click();
  await p.waitForTimeout(1600);
}
const stored2 = await p.evaluate(() => {
  const dishes = JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]');
  const d = dishes.find((x) => x.id === 'seed-audit-1');
  const big = d?.variants?.find((v) => v.name === '大份');
  return { overrides: big?.ingredientOverrides || 'MISS', smallWg: d?.weightGroups?.length };
});
console.log('联动落库 ' + JSON.stringify(stored2));

// —— 食客端：带佐料+联动的菜品打开详情，验证佐料区渲染 + 用量联动 ——
const dish2 = JSON.parse(JSON.stringify(dish));
dish2.weightGroups = [{ id: 'wg-chili', name: '辣椒', min: 0, max: 30, step: 5, grams: 10, spiceMode: true, zeroLabel: '不加' }];
dish2.variants = [
  { id: 'v-small', name: '小份', price: 10, isDefault: true, specRatio: '250g', ingredientOverrides: { 'i-noodle': '250g' } },
  { id: 'v-big', name: '大份', price: 13, specRatio: '350g', ingredientOverrides: { 'i-noodle': '350g' } },
];
await p.evaluate((d) => { localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d])); localStorage.setItem('obsidian_merchant_auth', ''); }, dish2);
await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5200);
const el = p.locator(`text=${DISH}`).first();
await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
await p.mouse.click((await el.boundingBox()).x + 60, (await el.boundingBox()).y + 20);
await p.waitForTimeout(1200);
const cust = await p.evaluate(() => {
  const root = document.querySelector('.dish-spec-sheet-v2');
  if (!root) return 'NO-SHEET';
  const specCards = [...root.querySelectorAll('.obs-spec-card')].map((c) => c.innerText.replace(/\s+/g, ' ').slice(0, 20));
  const ingQtys = [...root.querySelectorAll('.ing-card')].map((c) => c.innerText.replace(/\s+/g, ' ').match(/\d+g|[\d]+块/)?.[0] || '?');
  return { specCards, ingQtys };
});
console.log('食客端佐料卡+配料用量 ' + JSON.stringify(cust));
// 切大份看用量联动
const bigCard = p.locator('.obs-portion', { hasText: '大份' }).first();
if (await bigCard.count()) {
  await bigCard.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await p.mouse.click((await bigCard.boundingBox()).x + 40, (await bigCard.boundingBox()).y + 20);
  await p.waitForTimeout(700);
  const after = await p.evaluate(() =>
    [...document.querySelectorAll('.dish-spec-sheet-v2 .ing-card')].map((c) => c.innerText.replace(/\s+/g, ' ').match(/\d+g|[\d]+块/)?.[0] || '?')
  );
  console.log('切大份后配料用量 ' + JSON.stringify(after));
}
console.log('JS错误 ' + (errs.length ? JSON.stringify(errs.slice(0, 4)) : '无'));
await b.close();
