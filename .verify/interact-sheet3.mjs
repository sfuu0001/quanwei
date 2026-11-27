import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(2200);

// --- 打开葱花克重面板 ---
await p.locator('.obs-spec-card[data-name="葱花"]').first().evaluate((n) => n.scrollIntoView({ block: 'center' }));
await p.waitForTimeout(300);
await p.locator('.obs-spec-card[data-name="葱花"]').first().click();
await p.waitForTimeout(600);

// 把下拉面板滚进视口（避开吸底栏）
await p.evaluate(() => {
  const d = document.getElementById('spec-dropdown');
  const shell = document.querySelector('.dish-spec-sheet');
  const y = d.getBoundingClientRect().top + (shell?.scrollTop || 0) - 260;
  (shell || document.scrollingElement).scrollTop = y;
});
await p.waitForTimeout(500);

const geom = await p.evaluate(() => {
  const d = document.getElementById('spec-dropdown');
  const box = d.getBoundingClientRect();
  const bars = [...document.querySelectorAll('#spec-tree-bars .spec-bar')];
  const heights = bars.map((s) => Math.round(s.getBoundingClientRect().height));
  const sock = document.getElementById('spec-slider');
  return {
    dropdown: { top: Math.round(box.top), h: Math.round(box.height) },
    bars: { n: bars.length, min: Math.min(...heights), max: Math.max(...heights), uniq: [...new Set(heights)].slice(0, 8) },
    hiddenInput: sock ? { h: Math.round(sock.getBoundingClientRect().height), cls: sock.className.slice(0, 80) } : null,
    thumb: !!document.getElementById('spec-ripple-thumb'),
  };
});
console.log('几何 ' + JSON.stringify(geom));
await p.screenshot({ path: '.verify/sheet-v2-dd.png' });

// --- 拖拽滑杆 ---
const tr = p.locator('#spec-tree-slider');
const tb = await tr.boundingBox();
console.log('滑杆框 ' + JSON.stringify(tb));
if (tb) {
  await p.mouse.move(tb.x + tb.width * 0.15, tb.y + tb.height / 2);
  await p.mouse.down();
  await p.mouse.move(tb.x + tb.width * 0.8, tb.y + tb.height / 2, { steps: 14 });
  await p.mouse.up();
  await p.waitForTimeout(800);
}
const after = await p.evaluate(() => ({
  val: document.getElementById('spec-dropdown-val')?.textContent?.trim(),
  badge: document.querySelector('.obs-spec-card[data-name="葱花"] .obs-grams')?.textContent?.trim(),
  input: document.getElementById('spec-slider')?.value,
}));
console.log('拖拽后 ' + JSON.stringify(after));
await p.screenshot({ path: '.verify/sheet-v2-dd2.png' });

// --- 活动弹窗子块溢出 ---
await p.evaluate(() => document.getElementById('open-promo-btn').click());
await p.waitForTimeout(800);
const kids = await p.evaluate(() => {
  const m = document.getElementById('promo-modal');
  const panel = m.firstElementChild;
  const pr = panel.getBoundingClientRect();
  return [...panel.children].map((c) => {
    const r = c.getBoundingClientRect();
    return {
      cls: c.className.slice(0, 46),
      top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height),
      over: Math.round(r.bottom - pr.bottom),
      scroll: c.scrollHeight, client: c.clientHeight,
    };
  });
});
console.log('弹窗子块 ' + JSON.stringify(kids, null, 0));
await p.screenshot({ path: '.verify/sheet-v2-promo2.png' });

if (errs.length) console.log('错误:\n' + errs.join('\n'));
await b.close();
