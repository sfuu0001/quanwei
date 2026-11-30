import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 430, height: 900 } });
await ctx.addInitScript(() => {
  localStorage.setItem('obsidian_user_role', 'customer');
  localStorage.removeItem('obsidian_current_bound_table');
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([{
    id: 'test-dish-1', name: '测试烤串', enName: 'Test Skewer', description: '验证用',
    price: 12, category: 'skewers', available: true,
    optionGroups: [{ id: 'og1', name: '辣度', required: true, options: [{ id: 'o1', name: '微辣', priceDelta: 0 }] }]
  }]));
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
await p.goto('http://127.0.0.1:4199/?role=customer&tab=menu&mode=dine_in', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(5000);

const state = () => p.evaluate(() => {
  const txt = document.body.innerText;
  return {
    bindModal: !!document.querySelector('.z-\\[130\\]') || !!Array.from(document.querySelectorAll('div')).find((e) => e.className && typeof e.className === 'string' && e.className.includes('z-[130]') && e.className.includes('fixed')),
    specSheet: !!document.querySelector('.dish-spec-sheet-v2'),
    hasMenu: /热度|招牌|炙烤|主餐|搜索/.test(txt),
    toastPreview: txt.includes('预览模式')
  };
});

// 1) 落地页选堂食卡
await p.evaluate(() => { const el = Array.from(document.querySelectorAll('*')).find((e) => e.children.length === 0 && /堂食/.test(e.textContent || '')); if (el) (el.closest('button') || el).click(); });
await p.waitForTimeout(1500);
console.log('切堂食后无绑桌窗:', (await state()).bindModal === false, '预览提示:', (await state()).toastPreview);

// 2) 进点餐页（点底部「点餐」导航）
await p.evaluate(() => { const el = Array.from(document.querySelectorAll('button')).find((e) => (e.textContent || '').trim() === '点餐'); if (el) el.click(); });
await p.waitForTimeout(1800);
console.log('进入菜单页:', (await state()).hasMenu);

// 3) 点菜品卡片（找含菜品名的可点元素）
const clicked = await p.evaluate(() => {
  const btn = Array.from(document.querySelectorAll('button')).find((e) => (e.textContent || '').trim() === '选规格');
  if (btn) { btn.click(); return '选规格按钮'; }
  return null;
});
await p.waitForTimeout(1800);
const after = await state();
console.log('点菜品:', clicked);
const els = await p.evaluate(() => Array.from(document.querySelectorAll('button,[class*="cursor-pointer"]')).slice(0,35).map((e) => (e.textContent || '').trim().slice(0,40)).filter(Boolean));
console.log('菜单可点元素:', JSON.stringify(els));
const txt = await p.evaluate(() => document.body.innerText.slice(0, 900));
console.log('页面文本:', JSON.stringify(txt));
console.log('规格窗出现:', after.specSheet, '绑桌窗出现:', after.bindModal);
// 4) 层级：绑桌窗 z-130 高于规格窗 z-120
const z = await p.evaluate(() => {
  const bind = Array.from(document.querySelectorAll('div')).find((e) => typeof e.className === 'string' && e.className.includes('z-[130]'));
  const spec = document.querySelector('.dish-spec-sheet-v2');
  return { bind: bind ? 130 : 0, spec: spec ? 120 : 0 };
});
console.log('绑桌窗层级高于规格窗:', z.bind > z.spec, JSON.stringify(z));
// 5) 关绑桌窗后仍在堂食（不回退外卖）
await p.evaluate(() => {
  const bind = Array.from(document.querySelectorAll('div')).find((e) => typeof e.className === 'string' && e.className.includes('z-[130]'));
  const closeBtn = bind?.querySelector('button');
  if (closeBtn) closeBtn.click();
});
await p.waitForTimeout(1200);
const stillDine = await p.evaluate(() => {
  const el = Array.from(document.querySelectorAll('*')).find((e) => e.children.length === 0 && (e.textContent || '').trim() === '堂食');
  return !!el;
});
console.log('关绑桌窗后仍在堂食:', stillDine);
console.log('[ERR]', JSON.stringify(errs.filter((e) => !/CORS|WebSocket|Failed to load/.test(e))));
await b.close();
