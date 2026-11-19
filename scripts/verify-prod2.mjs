import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto('http://8.218.78.55/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(16000);
const CONFIG = { 'truck-01': { truckId: 'truck-01', updatedAt: new Date().toISOString(), items: [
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
  { categoryId: 'desserts', visible: false, order: 11, hideWhenEmpty: true } ] } };
await p.evaluate((cfg) => localStorage.setItem('obsidian_store_category_configs', JSON.stringify(cfg)), CONFIG);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(20000);
const probe = await p.evaluate(() => {
  const sections = [...document.querySelectorAll('[data-category-section]')].map((e) => e.getAttribute('data-category-section'));
  const dishImgs = document.querySelectorAll('[data-category-section] img').length;
  return { sections, dishImgs, dishCount: (JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]')).length };
});
console.log(JSON.stringify(probe));
await browser.close();
