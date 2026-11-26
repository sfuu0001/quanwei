// 验「规格变体」文字/图文/纯图：食客端三态 + 商家端开关
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const svg = (c1, c2) => 'data:image/svg+xml;base64,' + Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c1}"/><circle cx="150" cy="140" r="80" fill="${c2}"/></svg>`
).toString('base64');

const IMG_A = svg('#2b2420', '#c8a05a');
const IMG_B = svg('#1f2421', '#8fae7d');
const IMG_C = svg('#241f2b', '#a78bd0');

const DISH = {
  id: 'test-variant-dish',
  name: '岩烧和牛芝士堡',
  category: 'snacks',
  price: 48,
  imageUrl: IMG_A,
  description: '手打和牛肉饼，双面炙烤。',
  available: true,
  stock: 99,
  variants: [
    { id: 'v1', name: '标准单人份', price: 48, imageUrl: IMG_A, displayMode: 'text' },
    { id: 'v2', name: '豪华双拼', price: 68, imageUrl: IMG_B, displayMode: 'both' },
    { id: 'v3', name: '巨无霸三拼', price: 88, imageUrl: IMG_C, displayMode: 'image' },
  ],
};

const SESSION = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '本地演示店长', role: 'manager', roleTitle: '店长',
  permissions: ['menu:status_toggle', 'menu:price_edit', 'supply:order'], loginAt: Date.now(),
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });

// ---- 食客端 ----
const ctxA = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
await ctxA.addInitScript((d) => {
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
  localStorage.setItem('obsidian_coupon_wallet_guide_dismissed', '1');
}, DISH);
const pA = await ctxA.newPage();
await pA.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
await sleep(6500);
await pA.evaluate(() => {
  const els = [...document.querySelectorAll('button,div,article')].filter(
    (x) => (x.textContent || '').includes('岩烧和牛芝士堡') && x.getBoundingClientRect().height > 60
  );
  els[els.length - 1]?.click();
});
await sleep(2500);
await pA.evaluate(() => {
  const t = [...document.querySelectorAll('span,div')].find((e) => (e.textContent || '').trim() === '份量 / 规格');
  t?.scrollIntoView({ block: 'center' });
});
await sleep(600);
await pA.screenshot({ path: '.verify/variant-modes.png' });

console.log('CUSTOMER=' + JSON.stringify(await pA.evaluate(() => {
  const label = [...document.querySelectorAll('span,div')].find((e) => (e.textContent || '').trim() === '份量 / 规格');
  const wrap = label?.parentElement?.parentElement;
  if (!wrap) return { miss: true };
  const btns = [...wrap.querySelectorAll('button')];
  return btns.map((b) => {
    const txt = (b.textContent || '').trim().slice(0, 8);
    const img = b.querySelector('img');
    const r = b.getBoundingClientRect();
    return txt + ' | img=' + (img ? Math.round(img.getBoundingClientRect().width) + 'x' + Math.round(img.getBoundingClientRect().height) : 'none') + ' | box=' + Math.round(r.width) + 'x' + Math.round(r.height);
  });
})));

// ---- 商家端 ----
const ctxB = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctxB.addInitScript(({ s, d }) => {
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
  localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('menu'));
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
}, { s: SESSION, d: DISH });
const pB = await ctxB.newPage();
await pB.goto('http://127.0.0.1:3000/?role=merchant', { waitUntil: 'domcontentloaded' });
await sleep(7000);
await pB.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /参数|编辑/.test((x.textContent || '').trim()) && x.getBoundingClientRect().height > 16);
  b?.click();
});
await sleep(3000);
await pB.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /规格变体/.test((x.textContent || '').trim()));
  b?.click();
});
await sleep(2000);
await pB.evaluate(() => {
  const t = [...document.querySelectorAll('th')].find((e) => (e.textContent || '').trim() === '变体图');
  t?.scrollIntoView({ block: 'center' });
});
await sleep(600);
await pB.screenshot({ path: '.verify/variant-merchant.png' });
console.log('MERCHANT_TOGGLES=' + await pB.evaluate(() =>
  [...document.querySelectorAll('button[aria-pressed]')].filter((b) => ['文', '图文', '图'].includes((b.textContent || '').trim())).length
));
await browser.close();
