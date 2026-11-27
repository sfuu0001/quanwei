import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const bad = [];
p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace('http://127.0.0.1:4173', '')); });
p.on('pageerror', (e) => bad.push('PAGEERROR ' + e.message.slice(0, 120)));

await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5000);

// 图标命中抽查：现网字体是否覆盖主要静态图标
const ic = await p.evaluate(async () => {
  const set = new Set();
  document.querySelectorAll('.material-symbols-outlined').forEach((el) => {
    const t = (el.textContent || '').trim();
    if (/^[a-z0-9_]{2,60}$/.test(t)) set.add(t);
  });
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;font-size:24px';
  document.body.appendChild(host);
  const res = [];
  for (const n of set) {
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
const broken = ic.filter((i) => i.w > 30);
console.log('首页图标 ' + ic.length + ' 个，异常 ' + broken.length + (broken.length ? ' ' + JSON.stringify(broken.slice(0, 8)) : ''));
console.log('HTTP/JS ' + (bad.length ? JSON.stringify(bad.slice(0, 6)) : '无问题'));

await p.screenshot({ path: '.verify/app-v2-home.png' });
await b.close();
