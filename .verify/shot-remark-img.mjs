// 验「备注配图」：食客端芯片 + 商家端编辑区
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#c8b89a"/><circle cx="60" cy="52" r="26" fill="#f5e6c8"/><rect x="30" y="86" width="60" height="8" fill="#8a6d4b"/></svg>';
const IMG = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');

const DISH = {
  id: 'test-dish-1',
  name: '黑曜石松露金黄脆薯',
  category: 'snacks',
  price: 28,
  imageUrl: IMG,
  description: '比利时土豆两次慢炸金黄酥脆，翻裹意大利白松露油、天然海盐片。',
  available: true,
  stock: 99,
  optionGroups: [
    {
      name: '蘸酱选择',
      required: true,
      displayMode: 'both',
      choices: [
        { label: '特调黑松露美乃滋', extraPrice: 0, imageUrl: IMG },
        { label: '蜂蜜第戎芥末酱', extraPrice: 0, imageUrl: IMG },
      ],
    },
  ],
  remarkPresets: ['少放辣', '免葱花', '免香菜', '加辣', '免冰'],
  remarkPresetImages: { 少放辣: IMG, 免葱花: IMG, 加辣: IMG },
};

const SESSION = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '本地演示店长', role: 'manager', roleTitle: '店长',
  permissions: ['menu:status_toggle', 'menu:price_edit', 'supply:order'], loginAt: Date.now(),
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });

// ---------- 食客端 ----------
const ctxA = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
await ctxA.addInitScript((d) => localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d])), DISH);
const pA = await ctxA.newPage();
await pA.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
await sleep(6500);
await pA.evaluate(() => {
  const el = [...document.querySelectorAll('button,div,article')].find(
    (x) => (x.textContent || '').includes('黑曜石松露金黄脆薯') && x.getBoundingClientRect().height > 60
  );
  el?.click();
});
await sleep(1500);
await pA.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === '选规格');
  b?.click();
});
await sleep(2500);
await pA.evaluate(() => {
  const t = [...document.querySelectorAll('span,div')].find((e) => (e.textContent || '').trim() === '特别偏好备注');
  t?.scrollIntoView({ block: 'center' });
});
await sleep(700);
await pA.screenshot({ path: '.verify/remark-with-img.png' });
console.log('CUSTOMER_CHIPS=' + JSON.stringify(await pA.evaluate(() => {
  const names = ['少放辣', '免葱花', '免香菜', '加辣', '免冰'];
  return names.map((n) => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === n);
    if (!b) return n + ':缺失';
    return n + ':' + (b.querySelector('img') ? '有图' : '无图');
  });
})));

// ---------- 商家端 ----------
const ctxB = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctxB.addInitScript(({ s, d }) => {
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
  localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('menu'));
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
}, { s: SESSION, d: DISH });
const pB = await ctxB.newPage();
await pB.goto('http://127.0.0.1:3000/?role=merchant', { waitUntil: 'domcontentloaded' });
await sleep(7000);
await pB.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /参数|编辑/.test((x.textContent || '').trim()) && x.getBoundingClientRect().height > 16);
  b?.click();
});
await sleep(3000);
await pB.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /规格变体/.test((x.textContent || '').trim()));
  b?.click();
});
await sleep(2000);
await pB.evaluate(() => {
  const t = [...document.querySelectorAll('span,div')].find((e) => (e.textContent || '').trim().startsWith('快捷备注与配图'));
  t?.scrollIntoView({ block: 'start' });
});
await sleep(800);
await pB.screenshot({ path: '.verify/merchant-remark-config.png' });
console.log('HAS_BLOCK=' + (await pB.evaluate(() => document.body.innerText.includes('快捷备注与配图'))));
await browser.close();
