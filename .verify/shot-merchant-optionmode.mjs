import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SESSION = { isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001', name: '本地演示店长', role: 'manager', roleTitle: '店长',
  permissions: ['menu:status_toggle','menu:price_edit','supply:order'], loginAt: Date.now() };
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#c8b89a"/><circle cx="60" cy="52" r="26" fill="#f5e6c8"/></svg>';
const IMG = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const DISH = {
  id: 'test-dish-1', name: '黑曜石松露金黄脆薯', category: 'snacks', price: 28, imageUrl: IMG,
  description: '测试菜品', available: true, stock: 99,
  optionGroups: [{ name: '蘸酱选择', required: true, choices: [
    { label: '特调黑松露美乃滋', extraPrice: 0, imageUrl: IMG },
    { label: '蜂蜜第戎芥末酱', extraPrice: 0 },
  ]}],
};
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
await ctx.addInitScript(({ s, d }) => {
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
  localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('menu'));
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
}, { s: SESSION, d: DISH });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/?role=merchant', { waitUntil: 'domcontentloaded' });
await sleep(7000);
console.log('TEXT=' + JSON.stringify((await page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 200)))));
// 找「编辑」入口
const opened = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /参数|编辑/.test((x.textContent || '').trim()) && x.getBoundingClientRect().height > 16);
  if (!b) return false; b.click(); return true;
});
console.log('OPEN_EDIT=' + opened);
await sleep(3000);
const tabbed = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /规格变体/.test((x.textContent || '').trim()));
  if (!b) return false; b.click(); return true;
});
console.log('TAB_VARIANTS=' + tabbed);
await sleep(2000);
await page.evaluate(() => {
  const t = [...document.querySelectorAll('span,div')].find((e) => (e.textContent || '').trim().startsWith('选项组呈现方式'));
  t?.scrollIntoView({ block: 'start' });
});
await sleep(800);
await page.screenshot({ path: '.verify/merchant-option-mode.png' });
console.log('HAS_BLOCK=' + await page.evaluate(() => document.body.innerText.includes('选项组呈现方式')));
await browser.close();
