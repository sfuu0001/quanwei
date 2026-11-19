/** 生产站验证（只读 + 浏览器本地注入，不写云端） */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://8.218.78.55/';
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
const entry = await p.evaluate(() => null).catch(() => null);
await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(16000); // 首访自重载 + 设备认领
const entryHash = await p.evaluate(() => [...document.querySelectorAll('script[src]')].map((s) => s.src).join(','));
console.log('[entry]', entryHash.slice(0, 200));
await p.evaluate((cfg) => localStorage.setItem('obsidian_store_category_configs', JSON.stringify(cfg)), CONFIG);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(12000);
const probe = await p.evaluate(() => {
  const t = document.body.innerText;
  const sections = [...document.querySelectorAll('[data-category-section]')].map((e) => e.getAttribute('data-category-section'));
  return { sections, noodlesHidden: !sections.includes('noodles'), dessertsHidden: !sections.includes('desserts') };
});
console.log('[prod truck-01]', JSON.stringify(probe));
const s = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('C:/Users/Public/wb-p0-ws/scripts/prod-truck01.png', Buffer.from(s.data, 'base64'));
await browser.close();
