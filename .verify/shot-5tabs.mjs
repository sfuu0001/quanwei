import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SESSION = { isLoggedIn:true, phone:'13800000000', staffId:'s1', staffNo:'M001', name:'店长', role:'manager', roleTitle:'店长',
  permissions:['menu:status_toggle','menu:price_edit','supply:order','orders:view','report:view','tables:view','staff:manage_members'], loginAt: Date.now() };
const TABS = [['menu','菜品沽清'],['materials','物料与SKU'],['analytics','营收分析'],['inventory_close','打烊盘点'],['version_tracking','版本追踪']];
const browser = await chromium.launch({ executablePath: EXE, headless: true });
for (const [tab, label] of TABS) {
  const ctx = await browser.newContext({ viewport:{width:1600,height:1000}, deviceScaleFactor:1 });
  await ctx.addInitScript(({s,t}) => {
    localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
    localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify(t));
  }, {s:SESSION, t:tab});
  const page = await ctx.newPage();
  const errs=[]; page.on('pageerror', e=>errs.push(String(e).slice(0,100)));
  await page.goto('http://127.0.0.1:3000/?role=merchant', { waitUntil:'domcontentloaded' });
  await sleep(6500);
  await page.screenshot({ path: `.verify/r5-${tab}.png` });
  console.log(`${label}: errs=${errs.length}`);
  await ctx.close();
}
await browser.close();
