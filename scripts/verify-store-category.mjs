/**
 * 验收：门店独立分类侧边栏（本地预览 4201，入口 index-DHSl-NXK.js）
 * 场景：
 *  A. truck-01 配置只显示 [热销, skewers, yakitori, drinks] → 侧边栏恰为这 4 项
 *  B. truck-02 无配置 → 回退全局默认（全部分类）
 *  C. 切店后 activeCategory 校正（不落在幽灵分类上）
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4201/';

const CONFIG = {
  'truck-01': {
    truckId: 'truck-01',
    updatedAt: new Date().toISOString(),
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
    ]
  }
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();

const errors = [];
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });

async function sidebarNames() {
  return p.evaluate(() => {
    const bar = document.querySelector('[data-category-section]')?.parentElement;
    const aside = document.querySelector('aside') || bar;
    const texts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    while (walker.nextNode()) {
      const el = walker.currentNode;
      const cls = el.className && typeof el.className === 'string' ? el.className : '';
      if (/sidebar/i.test(cls) && el.querySelectorAll('button').length > 3) {
        return [...el.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean);
      }
    }
    return texts;
  });
}

// Step1: 打开首页（等首访自重载 14s），注入配置，reload
await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(15000);
await p.evaluate((cfg) => localStorage.setItem('obsidian_store_category_configs', JSON.stringify(cfg)), CONFIG);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(9000);

const namesT1 = await sidebarNames();
console.log('[truck-01 sidebar]', JSON.stringify(namesT1));

// Step2: 切到无配置的店（truckOptions 里的第二家）→ 回退全局
const switched = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')].filter((b) => /切换|门店|更换/.test(b.textContent || ''));
  return btns.length;
});
console.log('[switch buttons found]', switched);
// 直接写 activeTruckId 引擎键：查 localStorage 里门店键名
const keys = await p.evaluate(() => Object.keys(localStorage).filter((k) => /truck|store/i.test(k)));
console.log('[truck keys]', keys.join(','));
// 尝试点击门店切换器 UI
const storeBtn = p.locator('button', { hasText: /切换门店|门店/ }).first();
if (await storeBtn.count()) { await storeBtn.click().catch(() => {}); await p.waitForTimeout(1200); }
const options = await p.evaluate(() => [...document.querySelectorAll('button,[role=option],[role=menuitem]')].map((b) => (b.textContent || '').trim()).filter((t) => t && t.length < 20 && /店|车/.test(t)).slice(0, 12));
console.log('[store option texts]', JSON.stringify(options));

console.log('[console errors]', errors.length, errors.slice(0, 5).join(' | '));
await browser.close();
