// 注入一条带选项组的菜品，打开食客端详情弹层并截图
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#c8b89a"/><circle cx="60" cy="52" r="26" fill="#f5e6c8"/><rect x="30" y="86" width="60" height="8" fill="#8a6d4b"/></svg>';
const IMG = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');

const DISH = {
  id: 'test-dish-1', name: '黑曜石松露金黄脆薯', enName: 'Obsidian Truffle Fries',
  category: 'snacks', price: 28, originalPrice: 36, imageUrl: IMG,
  description: '比利时土豆两次慢炸金黄酥脆，翻裹意大利白松露油、天然海盐片、陈年佩科里诺羊奶干酪与食用竹炭金粉。',
  available: true, stock: 99,
  optionGroups: [
    { name: '蘸酱选择', required: true, displayMode: 'both', choices: [
      { label: '特调黑松露美乃滋', extraPrice: 0, imageUrl: IMG },
      { label: '蜂蜜第戎芥末酱', extraPrice: 0, imageUrl: IMG },
      { label: '车达芝士熔岩酱', extraPrice: 4, imageUrl: IMG },
    ]},
    { name: '加料升级', required: false, displayMode: 'text', choices: [
      { label: '双倍松露酱', extraPrice: 6 },
      { label: '现刨帕玛森', extraPrice: 3 },
    ]},
    { name: '摆盘样式', required: false, displayMode: 'image', choices: [
      { label: '经典纸盒', extraPrice: 0, imageUrl: IMG },
      { label: '黑岩盘装', extraPrice: 2, imageUrl: IMG },
    ]},
  ],
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
await ctx.addInitScript((dish) => {
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([dish]));
}, DISH);
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
await sleep(6500);
console.log('TEXT=' + JSON.stringify((await page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 200)))));

const opened = await page.evaluate(() => {
  const el = [...document.querySelectorAll('button,div,article')].find((x) => (x.textContent || '').includes('黑曜石松露金黄脆薯') && x.getBoundingClientRect().height > 60);
  if (!el) return false;
  el.click();
  return true;
});
console.log('OPENED=' + opened);
await sleep(1500);
const spec = await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === '选规格');
  if (!el) return false;
  el.click();
  return true;
});
console.log('CLICK_SPEC=' + spec);
await sleep(2500);
await page.screenshot({ path: '.verify/dish-modal.png', fullPage: false });
await page.evaluate(() => {
  const t = [...document.querySelectorAll('span,div')].find((e) => (e.textContent || '').trim() === '特别偏好备注');
  t?.scrollIntoView({ block: 'center' });
});
await sleep(800);
await page.screenshot({ path: '.verify/dish-modal-remark.png', fullPage: false });
const chips = await page.evaluate(() => {
  const pick = (t) => [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === t);
  const info = (el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, color: c.color, border: c.borderTopColor, weight: c.fontWeight }; };
  const before = pick('少放辣') ? info(pick('少放辣')) : null;
  pick('少放辣')?.click();
  return { before };
});
await sleep(500);
const after = await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === '少放辣');
  if (!el) return null; const c = getComputedStyle(el);
  return { bg: c.backgroundColor, color: c.color, border: c.borderTopColor, weight: c.fontWeight };
});
console.log('CHIP_UNSEL=' + JSON.stringify(chips.before));
console.log('CHIP_SEL=' + JSON.stringify(after));
await page.screenshot({ path: '.verify/dish-modal-remark-on.png', fullPage: false });
console.log('MODAL_TEXT=' + JSON.stringify((await page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 260)))));
console.log('ERRS=' + JSON.stringify(errs.slice(0, 3)));
await browser.close();
