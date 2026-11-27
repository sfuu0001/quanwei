import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const bad = [];
p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace('http://127.0.0.1:4173', '')); });
p.on('pageerror', (e) => bad.push('PAGEERROR ' + e.message.slice(0, 140)));

const dish = {
  id: 'seed-sheet-1',
  name: '红烧牛肉面',
  enName: 'BRAISED BEEF NOODLE',
  description: '牛骨高汤小火慢炖 4 小时，牛腩切块厚实软烂。',
  price: 10,
  originalPrice: 12.5,
  prevPrice: 12.5,
  category: 'noodles',
  orderType: 'both',
  typeTag: '堂食',
  prepTime: '约8m',
  imageUrl: '/img/dish-noodle-braised-beef.webp',
  available: true,
  badges: [],
};

await p.addInitScript((d) => {
  try { localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d])); } catch {}
}, dish);

await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5000);

const cardInfo = await p.evaluate(() => {
  const txt = document.body.innerText;
  return { hasDish: txt.includes('红烧牛肉面'), len: txt.length, sample: txt.replace(/\s+/g, ' ').slice(0, 120) };
});
console.log('菜单 ' + JSON.stringify(cardInfo));
await p.screenshot({ path: '.verify/app-v2-menu.png' });

// 点菜品卡
const hit = p.getByText('红烧牛肉面', { exact: false }).first();
const n = await hit.count();
console.log('菜品文本命中 ' + n);
if (n) {
  await hit.click({ force: true });
  await p.waitForTimeout(1500);
}
const opened = await p.evaluate(() => {
  const el = document.querySelector('.dish-spec-sheet');
  if (!el) return null;
  const cs = getComputedStyle(el);
  return {
    rect: { w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) },
    pos: cs.position, z: cs.zIndex,
    icons: el.querySelectorAll('.material-symbols-outlined').length,
    title: el.querySelector('h1')?.textContent?.trim(),
  };
});
console.log('新界面 ' + JSON.stringify(opened));
await p.screenshot({ path: '.verify/app-v2-sheet.png' });

// Esc 关闭
if (opened) {
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  console.log('Esc 后仍存在? ' + await p.evaluate(() => !!document.querySelector('.dish-spec-sheet')));
  console.log('body overflow 复原? ' + await p.evaluate(() => document.body.style.overflow || '(empty)'));
}

console.log('HTTP/JS ' + (bad.length ? JSON.stringify(bad.slice(0, 6)) : '无问题'));
await b.close();
