import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });

const clickCenter = async (p, sel) => {
  const el = p.locator(sel).first();
  if (!(await el.count())) return 'NO-EL';
  await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(180);
  const box = await el.boundingBox();
  if (!box) return 'NO-BOX';
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(420);
  return 'ok';
};

// ---------- A. 多选：一次加两个规格 ----------
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const logs = [];
  p.on('console', (m) => logs.push(m.text()));
  p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load' });
  await p.waitForTimeout(2000);

  console.log('多选开关 -> ' + await clickCenter(p, '#quick-multi-toggle'));
  console.log('选小份   -> ' + await clickCenter(p, '.obs-portion[data-label="小份"]'));
  console.log('选加肉双拼 -> ' + await clickCenter(p, '.obs-portion[data-label="加肉双拼"]'));
  const state = await p.evaluate(() => ({
    total: document.getElementById('obs-total')?.textContent?.trim(),
    saved: document.getElementById('obs-saved-inline')?.textContent?.trim(),
    cart: document.getElementById('obs-add-cart-label')?.textContent?.trim(),
    portionPill: document.getElementById('ing-portion-name')?.textContent?.trim(),
  }));
  console.log('多选状态 ' + JSON.stringify(state));

  logs.length = 0;
  console.log('加购     -> ' + await clickCenter(p, '#obs-add-cart-btn'));
  await p.waitForTimeout(1100);
  const adds = logs.filter((l) => l.startsWith('[ADD]'));
  console.log('多选载荷 ' + (adds.length ? adds.join(' || ') : '（未触发）'));
  console.log('多选错误 ' + (logs.filter((l) => l.startsWith('PAGEERROR')).join(' | ') || '无'));
  await p.screenshot({ path: '.verify/wired-multi.png' });
  await ctx.close();
}

// ---------- B. 极简菜品：什么都没有 ----------
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const logs = [];
  p.on('console', (m) => logs.push(m.text()));
  p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html?min=1', { waitUntil: 'load' });
  await p.waitForTimeout(2000);

  const vis = await p.evaluate(() => {
    const visOf = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return 'NO-EL';
      const cs = getComputedStyle(el);
      return cs.display === 'none' || el.closest('.hidden') ? 'hidden' : 'shown';
    };
    return {
      ingredientSection: visOf('#portion-ingredients-section'),
      portionTrack: visOf('#portion-track'),
      specTrack: visOf('#spec-track'),
      quickDock: visOf('#quick-portion-dock'),
      promoBtn: visOf('#open-promo-btn'),
      unit: document.getElementById('obs-unit-price')?.textContent?.trim(),
      total: document.getElementById('obs-total')?.textContent?.trim(),
      bodyH: Math.round(document.querySelector('.dish-spec-sheet')?.scrollHeight || 0),
    };
  });
  console.log('极简状态 ' + JSON.stringify(vis));

  logs.length = 0;
  console.log('极简加购 -> ' + await clickCenter(p, '#obs-add-cart-btn'));
  await p.waitForTimeout(1100);
  console.log('极简载荷 ' + (logs.filter((l) => l.startsWith('[ADD]')).join(' || ') || '（未触发）'));
  console.log('极简错误 ' + (logs.filter((l) => l.startsWith('PAGEERROR')).join(' | ') || '无'));
  await p.screenshot({ path: '.verify/wired-minimal.png' });
  await ctx.close();
}

await b.close();
