import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import { readFileSync } from 'node:fs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 600, height: 400 }, deviceScaleFactor: 2 })).newPage();
await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load' });
await p.waitForTimeout(2000);

await p.evaluate(() => {
  const host = document.createElement('div');
  host.id = 'axistest';
  host.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#fff;padding:8px;display:flex;gap:8px';
  const mk = (fill, weight) => {
    const s = document.createElement('span');
    s.className = 'material-symbols-outlined';
    s.textContent = 'workspace_premium';
    s.style.cssText = `font-size:64px;line-height:1;color:#111;font-variation-settings:'FILL' ${fill},'wght' ${weight},'GRAD' 0,'opsz' 48`;
    s.dataset.k = `f${fill}w${weight}`;
    return s;
  };
  host.append(mk(0, 400), mk(1, 400), mk(0, 700), mk(1, 700));
  document.body.appendChild(host);
});
await p.waitForTimeout(900);

const set = ['f0w400', 'f1w400', 'f0w700', 'f1w700'];
const bufs = {};
for (const k of set) {
  const el = p.locator(`[data-k="${k}"]`);
  const buf = await el.screenshot();
  bufs[k] = buf;
  console.log(k + '  ' + buf.length + ' bytes');
}
const eq = (a, b) => Buffer.compare(bufs[a], bufs[b]) === 0;
console.log('FILL 0 vs 1 (w400) 相同? ' + eq('f0w400', 'f1w400'));
console.log('FILL 0 vs 1 (w700) 相同? ' + eq('f0w700', 'f1w700'));
console.log('wght 400 vs 700 (FILL0) 相同? ' + eq('f0w400', 'f0w700'));
await p.screenshot({ path: '.verify/axis-test.png' });
await b.close();
