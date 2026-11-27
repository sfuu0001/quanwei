import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(2500);

// ---- 图标连字断言：图标名若命中连字，宽度约等于 1em，否则是一串字母 ----
const iconAudit = await p.evaluate(async () => {
  const names = new Set();
  document.querySelectorAll('.material-symbols-outlined').forEach((el) => {
    const t = (el.textContent || '').trim();
    if (/^[a-z0-9_]{2,60}$/.test(t)) names.add(t);
  });
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;font-size:24px';
  document.body.appendChild(host);
  const out = [];
  for (const n of names) {
    const s = document.createElement('span');
    s.className = 'material-symbols-outlined';
    s.textContent = n;
    host.appendChild(s);
    const w = s.getBoundingClientRect().width;
    out.push({ name: n, w: Math.round(w * 10) / 10, ok: w <= 30 });
    s.remove();
  }
  host.remove();
  return out.sort((a, b) => b.w - a.w);
});

const bad = iconAudit.filter((i) => !i.ok);
console.log('页面图标 ' + iconAudit.length + ' 个，异常 ' + bad.length);
if (bad.length) console.log('异常清单：' + bad.map((b) => `${b.name}(${b.w}px)`).join(' '));

// ---- 字体族断言 ----
const fam = await p.evaluate(() => {
  const pick = (sel) => {
    const el = document.querySelector(sel);
    return el ? getComputedStyle(el).fontFamily : 'NOT-FOUND';
  };
  return {
    body: pick('.dish-spec-sheet'),
    title: pick('.dish-spec-sheet h1, .dish-spec-sheet .font-display'),
  };
});
console.log('字体：' + JSON.stringify(fam));

// ---- 截图：首屏 + 逐屏 ----
const H = await p.evaluate(() => document.querySelector('.dish-spec-sheet')?.scrollHeight || document.body.scrollHeight);
console.log('滚动高度 ' + H);
await p.screenshot({ path: '.verify/sheet-v2-top.png' });

const shots = Math.min(6, Math.ceil(H / 844));
for (let i = 1; i < shots; i++) {
  await p.evaluate((y) => {
    const el = document.querySelector('.dish-spec-sheet') || document.scrollingElement;
    el.scrollTop = y;
  }, i * 844);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `.verify/sheet-v2-${i}.png` });
}
console.log('截图 ' + shots + ' 张');
if (errs.length) console.log('控制台错误：\n' + errs.slice(0, 10).join('\n'));
await b.close();
