import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html?prod=1', { waitUntil: 'load' });
await p.waitForTimeout(1800);
const st = await p.evaluate(() => ({
  portions: [...document.querySelectorAll('.obs-portion')].map((c) => ({
    label: c.getAttribute('data-label'),
    sub: c.querySelector('.obs-sub')?.textContent?.trim(),
    extra: c.getAttribute('data-extra'),
    img: c.querySelector('img')?.getAttribute('src') || '(占位)',
  })),
  optionSections: [...document.querySelectorAll('[data-option-group]')].map((s) => s.querySelector('h3')?.textContent?.trim()),
  dockChips: [...document.querySelectorAll('.quick-portion-chip')].map((c) => c.textContent.trim()),
  unit: document.getElementById('obs-unit-price')?.textContent?.trim(),
  total: document.getElementById('obs-total')?.textContent?.trim(),
  saved: document.getElementById('obs-saved-inline')?.textContent?.trim(),
}));
console.log(JSON.stringify(st, null, 1));
console.log('错误 ' + (errs.length ? errs.join('|') : '无'));
await p.screenshot({ path: '.verify/prod-shape-top.png' });
await p.evaluate(() => { const s = document.querySelector('.dish-spec-sheet'); if (s) s.scrollTop = 420; });
await p.waitForTimeout(400);
await p.screenshot({ path: '.verify/prod-shape-portion.png' });
await b.close();
