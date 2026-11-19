/** 补充规则验收：自动分配 / 手动清单 / 显示名覆盖（4201，入口 index-YGnn3_wA.js） */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4201/';

// 场景1：无配置（自动分配默认）→ 侧边栏只显本店有货的分类
// 场景2：手动清单 autoAssign=false + skewers 显示名覆盖「本店招牌串」+ noodles 隐藏
const MANUAL = {
  'truck-01': { truckId: 'truck-01', autoAssign: false, updatedAt: new Date().toISOString(),
    items: [
      { categoryId: 'popular', visible: true, order: 0, hideWhenEmpty: true },
      { categoryId: 'skewers', visible: true, order: 1, displayName: '本店招牌串', hideWhenEmpty: true },
      { categoryId: 'drinks', visible: true, order: 2, hideWhenEmpty: true },
      { categoryId: 'noodles', visible: false, order: 3, hideWhenEmpty: true },
      { categoryId: 'desserts', visible: true, order: 3, hideWhenEmpty: true },
      { categoryId: 'yakitori', visible: false, order: 5, hideWhenEmpty: true },
      { categoryId: 'steamed', visible: false, order: 6, hideWhenEmpty: true },
      { categoryId: 'claypot', visible: false, order: 7, hideWhenEmpty: true },
      { categoryId: 'baked', visible: false, order: 8, hideWhenEmpty: true },
      { categoryId: 'western', visible: false, order: 9, hideWhenEmpty: true },
      { categoryId: 'mains', visible: false, order: 10, hideWhenEmpty: true },
      { categoryId: 'snacks', visible: false, order: 11, hideWhenEmpty: true }
    ] }
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
const shot = async (n) => { const s = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`C:/Users/Public/wb-p0-ws/scripts/${n}.png`, Buffer.from(s.data, 'base64')); };
const probe = () => p.evaluate(() => {
  const t = document.body.innerText;
  const sections = [...document.querySelectorAll('[data-category-section]')].map((e) => e.getAttribute('data-category-section'));
  const sidebarCats = [...document.querySelectorAll('[data-sidebar-category]')].map((e) => e.getAttribute('data-sidebar-category'));
  return { sidebarCats, sections, labelSkewers: t.includes('本店招牌串'), labelSkewersOld: t.includes('炭烤串串'), noodlesHidden: !t.includes('面食工坊') };
});

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(15000);

// S1: 清掉配置 → 自动分配
await p.evaluate(() => localStorage.removeItem('obsidian_store_category_configs'));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(10000);
const s1 = await probe();
console.log('[S1 自动分配默认]', JSON.stringify(s1));
await shot('rule-s1-auto');

// S2: 手动清单 + 显示名覆盖
await p.evaluate((cfg) => localStorage.setItem('obsidian_store_category_configs', JSON.stringify(cfg)), MANUAL);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(10000);
const s2 = await probe();
console.log('[S2 手动清单+覆盖名]', JSON.stringify(s2));
await shot('rule-s2-manual');
await browser.close();
