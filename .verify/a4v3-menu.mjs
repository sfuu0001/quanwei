// 01 号餐车 A4v3 七道新菜端到端验证：菜单渲染 / 图片 / 详情配料 / 商家端可见
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));

await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5200);

// 菜单页：检查 7 道菜卡片名 / 价格 / 图片加载
const menu = await p.evaluate(() => {
  const names = ['红烧牛肉面', '海鲜面', '牛杂面', '肉丝拌川', '大排面', '鸭腿面', '雪花冰皮煎饺'];
  const txt = document.body.innerText;
  const imgs = [...document.querySelectorAll('img')].filter((i) =>
    (i.getAttribute('src') || '').includes('a4v3-dish-')
  );
  return {
    found: names.map((n) => n + ':' + (txt.includes(n) ? 'Y' : 'N')),
    a4imgs: imgs.length,
    broken: imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src.slice(-20)),
  };
});
console.log('菜单渲染 ' + JSON.stringify(menu));

// 打开第一道菜详情：验证 TOP1 角标 + 6 项配料 + 主图
const el = p.locator('text=红烧牛肉面').first();
await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
const bb = await el.boundingBox();
await p.mouse.click(bb.x + 60, bb.y + 20);
await p.waitForTimeout(1400);
const detail = await p.evaluate(() => {
  const root = document.querySelector('.dish-spec-sheet-v2');
  if (!root) return 'NO-SHEET';
  const txt = root.innerText;
  return {
    title: txt.includes('红烧牛肉面'),
    topBadge: txt.includes('TOP1'),
    subtitle: txt.includes('大块牛腩，红烧浓汤'),
    ingCards: root.querySelectorAll('.ing-card').length,
    ingNames: [...root.querySelectorAll('.ing-card')].map((c) =>
      c.querySelector('img')?.getAttribute('alt') || '?'
    ),
    brokenImgs: [...root.querySelectorAll('img')].filter((i) => !i.complete || i.naturalWidth === 0).length,
  };
});
console.log('红烧牛肉面详情 ' + JSON.stringify(detail));
await p.screenshot({ path: '.verify/a4v3-cust-detail.png' });
await p.evaluate(() => document.getElementById('portion-ingredients-section')?.scrollIntoView({ block: 'start' }));
await p.waitForTimeout(400);
await p.screenshot({ path: '.verify/a4v3-cust-ing.png' });

console.log('JS错误 ' + (errs.length ? JSON.stringify(errs.slice(0, 3)) : '无'));
await b.close();
