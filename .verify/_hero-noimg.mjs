import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html?noimg=1', { waitUntil: 'load' });
await p.waitForTimeout(1600);
const info = await p.evaluate(() => {
  const el = document.getElementById('obs-img');
  return { tag: el?.tagName, cls: (el?.className || '').slice(0, 60), counter: document.getElementById('obs-counter')?.textContent };
});
console.log(JSON.stringify(info));
await p.locator('#dish-title-section').scrollIntoViewIfNeeded();
await p.evaluate(() => { const s = document.querySelector('.dish-spec-sheet'); if (s) s.scrollTop = 0; });
await p.waitForTimeout(300);
await p.screenshot({ path: '.verify/noimg-hero.png', clip: { x: 0, y: 0, width: 390, height: 340 } });
await b.close();
