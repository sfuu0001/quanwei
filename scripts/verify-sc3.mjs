/** 最终验收：门店独立分类（4201，入口 index-DClkp7t3.js） */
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
const shot = async (name) => {
  const s = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`C:/Users/Public/wb-p0-ws/scripts/${name}.png`, Buffer.from(s.data, 'base64'));
};

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(15000);
await p.evaluate((cfg) => localStorage.setItem('obsidian_store_category_configs', JSON.stringify(cfg)), CONFIG);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(12000);

const probe1 = await p.evaluate(() => {
  const t = document.body.innerText;
  const sections = [...document.querySelectorAll('[data-category-section]')].map((e) => e.getAttribute('data-category-section'));
  return {
    sections,
    visibleCats: sections.filter((c) => t.includes({ skewers: '炭烤串串', yakitori: '日式烧鸟', drinks: '特调饮品', noodles: '面食工坊', desserts: '法式甜品', western: '精致西餐', mains: '主食简餐', snacks: '酥脆小食', steamed: '蒸炖', claypot: '焗煲', baked: '芝士焗物' }[c] || '?')),
    noodlesInStream: sections.includes('noodles'),
    dessertsInStream: sections.includes('desserts')
  };
});
console.log('[T1 truck-01]', JSON.stringify(probe1));
await shot('sc-truck01');

// 切店：点头部的门店名按钮 → 选 02 号店
const switcher = p.locator('button', { hasText: '黑曜石 01 号流动餐车' }).first();
if (await switcher.count()) {
  await switcher.click({ timeout: 5000 }).catch((e) => console.log('[switcher click fail]', String(e).slice(0, 100)));
  await p.waitForTimeout(1500);
  const opt2 = p.locator('button', { hasText: '黑曜石 02 号流动餐车' }).first();
  if (await opt2.count()) {
    await opt2.click({ timeout: 5000 }).catch((e) => console.log('[opt2 click fail]', String(e).slice(0, 100)));
    await p.waitForTimeout(4000);
  } else {
    const texts = await p.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter((t) => t.includes('02') || t.includes('门店')).slice(0, 10));
    console.log('[no opt2; candidates]', JSON.stringify(texts));
  }
} else {
  console.log('[no switcher]');
}
const probe2 = await p.evaluate(() => {
  const t = document.body.innerText;
  const sections = [...document.querySelectorAll('[data-category-section]')].map((e) => e.getAttribute('data-category-section'));
  return {
    truckId: JSON.parse(localStorage.getItem('obsidian_truck_info') || '{}').id,
    sections,
    noodlesVisible: t.includes('面食工坊'),
    dessertsVisible: t.includes('法式甜品'),
    toast: t.includes('已切换当前门店')
  };
});
console.log('[T2 truck-02]', JSON.stringify(probe2));
await shot('sc-truck02');
await browser.close();
