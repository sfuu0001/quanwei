import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const bad = [];
p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
p.on('pageerror', (e) => bad.push('PAGEERROR ' + e.message));

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(2500);

// 图片全量
const imgs = await p.evaluate(() => [...document.querySelectorAll('.dish-spec-sheet img')]
  .map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })));
console.log('图片 ' + imgs.length + ' 张，失败 ' + JSON.stringify(imgs.filter((i) => !i.ok)));

// 配料横向滚动到末尾，看第 5 张（秘制卤蛋）
await p.evaluate(() => { const t = document.getElementById('ing-track'); if (t) t.scrollLeft = t.scrollWidth; });
await p.waitForTimeout(600);
await p.evaluate(() => document.getElementById('ing-track')?.scrollIntoView({ block: 'center' }));
await p.waitForTimeout(400);
await p.screenshot({ path: '.verify/sheet-v2-ing5.png' });
const ing = await p.evaluate(() => [...document.querySelectorAll('.ing-card')].map((c) => c.textContent.replace(/\s+/g, ' ').trim().slice(0, 20)));
console.log('配料卡 ' + JSON.stringify(ing));

// 优惠券页签（正确选择器）
await p.evaluate(() => document.getElementById('open-promo-btn').click());
await p.waitForTimeout(600);
await p.click('.promo-tab[data-tab="coupons"]');
await p.waitForTimeout(600);
const tab = await p.evaluate(() => ({
  actHidden: document.getElementById('panel-activities').classList.contains('hidden'),
  cpHidden: document.getElementById('panel-coupons').classList.contains('hidden'),
  coupons: document.getElementById('panel-coupons').children.length,
  btns: [...document.querySelectorAll('#panel-coupons button')].map((b) => b.textContent.trim()),
}));
console.log('页签 ' + JSON.stringify(tab));
await p.screenshot({ path: '.verify/sheet-v2-coupon2.png' });

// 回到活动页签
await p.click('.promo-tab[data-tab="activities"]');
await p.waitForTimeout(400);
console.log('切回 ' + JSON.stringify(await p.evaluate(() => ({
  actHidden: document.getElementById('panel-activities').classList.contains('hidden'),
}))));

console.log('HTTP/JS ' + (bad.length ? JSON.stringify(bad.slice(0, 5)) : '无问题'));
await b.close();
