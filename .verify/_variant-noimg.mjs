import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });

const probe = async (qs, tag) => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html' + qs, { waitUntil: 'load' });
  await p.waitForTimeout(1600);
  const info = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('.obs-portion')];
    return cards.map((c) => {
      const img = c.querySelector('img');
      return {
        label: c.getAttribute('data-label'),
        src: img ? (img.getAttribute('src') || '(空)') : '(无 img)',
        loaded: img ? img.complete && img.naturalWidth > 0 : null,
      };
    });
  });
  // 隐藏吸底栏，避免遮挡截图
  await p.evaluate(() => {
    const f = document.querySelector('.dish-spec-sheet footer');
    if (f) f.style.visibility = 'hidden';
    document.querySelectorAll('.dish-spec-sheet [class*="fixed"][class*="bottom-0"]').forEach((e) => (e.style.visibility = 'hidden'));
    document.getElementById('portion-track')?.scrollIntoView({ block: 'center' });
  });
  await p.waitForTimeout(400);
  await p.locator('#portion-track').screenshot({ path: `.verify/noimg-${tag}.png` });
  console.log(tag + ' ' + JSON.stringify(info));
  console.log(tag + ' 错误 ' + (errs.length ? errs.join('|') : '无'));
  await p.close();
};

// A0: 规格都传了图
await probe('', 'A0-各自传图');
// A: 菜品有主图，规格没传图
await probe('?noimg=variants', 'A-继承主图');
// B: 菜品也没主图
await probe('?noimg=1', 'B-全无图');
await b.close();
