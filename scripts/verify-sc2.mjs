import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4201/';
const CONFIG = {
  'truck-01': { truckId: 'truck-01', updatedAt: new Date().toISOString(),
    items: [
      { categoryId: 'popular', visible: true, order: 0, hideWhenEmpty: true },
      { categoryId: 'skewers', visible: true, order: 1, hideWhenEmpty: true },
      { categoryId: 'yakitori', visible: true, order: 2, hideWhenEmpty: true },
      { categoryId: 'drinks', visible: true, order: 3, hideWhenEmpty: true },
      { categoryId: 'noodles', visible: false, order: 4, hideWhenEmpty: true },
      { categoryId: 'steamed', visible: false, order: 5, hideWhenEmpty: true },
      { categoryId: 'claypot', visible: false, order: 6, hideWhenEmpty: true },
      { categoryId: 'baked', visible: false, order: 7, hideWhenEmpty: true },
      { categoryId: 'western', visible: false, order: 8, hideWhenEmpty: true },
      { categoryId: 'mains', visible: false, order: 9, hideWhenEmpty: true },
      { categoryId: 'snacks', visible: false, order: 10, hideWhenEmpty: true },
      { categoryId: 'desserts', visible: false, order: 11, hideWhenEmpty: true }
    ] }
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(15000);
await p.evaluate((cfg) => localStorage.setItem('obsidian_store_category_configs', JSON.stringify(cfg)), CONFIG);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(12000);

// 截图看当前页面
const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('C:/Users/Public/wb-p0-ws/scripts/sc-viewport.png', Buffer.from(shot.data, 'base64'));

// 全页文本探针：找侧边栏特征词
const probe = await p.evaluate(() => {
  const t = document.body.innerText.slice(0, 3000);
  return {
    hasSkewers: t.includes('炭烤串串'),
    hasYakitori: t.includes('日式烧鸟'),
    hasDrinks: t.includes('特调饮品'),
    hasNoodles: t.includes('面食'),
    hasDesserts: t.includes('法式甜品'),
    popularCount: (t.match(/热销/g) || []).length,
    dishCards: document.querySelectorAll('[data-category-section]').length,
    url: location.href,
    truckId: localStorage.getItem('obsidian_active_truck_id') || localStorage.getItem('obsidian_truck_info')?.slice(0, 120)
  };
});
console.log(JSON.stringify(probe, null, 1));

// 找出侧边栏按钮容器（DeliveryCategorySidebar 渲染的特征）
const sb = await p.evaluate(() => {
  const cands = [...document.querySelectorAll('div,aside,nav')].filter((el) => {
    const btns = [...el.querySelectorAll('button')];
    return btns.length >= 5 && btns.slice(0, 6).every((b) => (b.textContent || '').length < 12);
  });
  const el = cands[cands.length - 1];
  return el ? [...el.querySelectorAll('button')].map((b) => (b.textContent || '').trim()) : null;
});
console.log('[sidebar candidates]', JSON.stringify(sb));
await browser.close();
