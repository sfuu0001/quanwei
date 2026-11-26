// 验优惠券引导气泡：首页位置 + 打开弹层后是否隐藏
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#c8b89a"/><circle cx="60" cy="52" r="26" fill="#f5e6c8"/></svg>';
const IMG = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const DISH = {
  id: 'test-dish-1', name: '黑曜石松露金黄脆薯', category: 'snacks', price: 28, imageUrl: IMG,
  description: '比利时土豆两次慢炸金黄酥脆。', available: true, stock: 99,
  remarkPresets: ['少放辣', '免葱花', '免香菜', '加辣', '免冰'],
  remarkPresetImages: { 少放辣: IMG, 免葱花: IMG },
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
await ctx.addInitScript((d) => {
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
  localStorage.removeItem('obsidian_coupon_wallet_guide_dismissed'); // 保证气泡会出现
}, DISH);
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
await sleep(7000);

const bubble = () => page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('优惠券包上线啦'));
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return {
    x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    inViewport: r.x >= 0 && r.y >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
  };
});

const home = await bubble();
console.log('HOME_BUBBLE=' + JSON.stringify(home));
await page.screenshot({ path: '.verify/bubble-home.png' });

// 打开菜品弹层
const clicked = await page.evaluate(() => {
  const els = [...document.querySelectorAll('button,div,article')].filter(
    (x) => (x.textContent || '').includes('黑曜石松露金黄脆薯') && x.getBoundingClientRect().height > 60
  );
  const el = els[els.length - 1];
  if (!el) return { ok: false, n: 0 };
  el.click();
  return { ok: true, n: els.length };
});
console.log('CLICK_DISH=' + JSON.stringify(clicked));
await sleep(1200);
const spec = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === '选规格');
  if (!b) return false;
  b.click(); return true;
});
console.log('CLICK_SPEC=' + spec);
await sleep(2200);
const inModal = await bubble();
console.log('MODAL_BUBBLE=' + JSON.stringify(inModal));
console.log('MODAL_OPEN=' + await page.evaluate(() => !!document.querySelector('[aria-modal="true"]')));
await page.screenshot({ path: '.verify/bubble-modal.png' });
await browser.close();
