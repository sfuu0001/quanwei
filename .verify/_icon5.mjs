import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load' });
await p.waitForTimeout(1800);
const out = await p.evaluate(async () => {
  const names = ['progress_activity','check_circle','shopping_bag','block','storefront'];
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;font-size:24px';
  document.body.appendChild(host);
  const res = [];
  for (const n of names) {
    const s = document.createElement('span');
    s.className = 'material-symbols-outlined';
    s.textContent = n;
    host.appendChild(s);
    res.push({ n, w: Math.round(s.getBoundingClientRect().width) });
    s.remove();
  }
  host.remove();
  return res;
});
console.log(JSON.stringify(out));
await b.close();
