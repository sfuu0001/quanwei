import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 430, height: 900 } });
await ctx.addInitScript(() => {
  localStorage.setItem('obsidian_user_role', 'customer');
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([{
    id: 'd1', name: '招牌牛腩面', enName: 'Beef Noodle', description: '牛骨高汤慢炖',
    price: 28, category: 'noodles', available: true,
    imageUrl: '', mediaList: [{ type: 'image', url: '' }],
    portions: [{ id: 'p1', label: '标准份', extra: 0, isQuickChip: true }],
    optionGroups: [{ id: 'og1', name: '辣度', required: true, options: [{ id: 'o1', name: '微辣', priceDelta: 0 }] }],
    ingredientGroups: [{ name: '主料', items: [{ name: '牛腩', amount: '120g' }] }]
  }]));
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
await p.goto('http://127.0.0.1:4201/?role=customer&tab=menu&dish=d1', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(5500);
await p.evaluate(() => { const btn = Array.from(document.querySelectorAll('button')).find((e) => (e.textContent || '').trim() === '选规格'); if (btn) btn.click(); });
await p.waitForTimeout(1800);
const r = await p.evaluate(() => {
  const sections = Array.from(document.querySelectorAll('[data-spec-section]')).map((e) => ({
    id: e.getAttribute('data-spec-section'),
    display: getComputedStyle(e).display,
    order: getComputedStyle(e).order
  }));
  const main = document.querySelector('main');
  return {
    sections,
    mainClass: main?.className || '',
    hasTitle: document.body.innerText.includes('招牌牛腩面')
  };
});
console.log('食客端 默认区块标记:', JSON.stringify(r.sections));
const t = await p.evaluate(() => document.body.innerText.slice(0, 600));
console.log('页面文本:', JSON.stringify(t));
console.log('食客端 main为flex-col:', r.mainClass.includes('flex-col'));
console.log('食客端 标题渲染:', r.hasTitle);
console.log('[ERR]', JSON.stringify(errs.filter((e) => !/CORS|WebSocket|Failed to load/.test(e))));
await b.close();
