import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SESSION = { isLoggedIn:true, phone:'13800000000', staffId:'s1', staffNo:'M001', name:'店长', role:'manager', roleTitle:'店长',
  permissions:['menu:status_toggle','menu:price_edit','supply:order','orders:view','report:view','tables:view','staff:manage_members','marketing:view','members:view'], loginAt: Date.now() };
const TABS = [['menu','沽清'],['marketing','营销活动'],['members','会员储值'],['category_brands','类目品牌'],['gps','停靠定位'],['scanner','扫码枪'],['cloud_sync','云同步'],['version_tracking','版本追踪']];
const browser = await chromium.launch({ executablePath: EXE, headless: true });
for (const [tab, label] of TABS) {
  const ctx = await browser.newContext({ viewport:{width:1440,height:900}, deviceScaleFactor:1 });
  await ctx.addInitScript(({s,t}) => {
    localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
    localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify(t));
  }, {s:SESSION, t:tab});
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:3000/?role=merchant', { waitUntil:'domcontentloaded' });
  await sleep(6500);
  const m = await page.evaluate(() => {
    const main = document.querySelector('.flex-1.min-w-0');
    const cards = [...document.querySelectorAll('div')].filter(d => {
      const c = getComputedStyle(d);
      return c.borderTopWidth === '1px' && c.borderTopColor !== 'rgba(0, 0, 0, 0)' && d.getBoundingClientRect().height > 60;
    });
    const radii = new Set(); const borders = new Set(); const bgs = new Set();
    cards.slice(0, 14).forEach(d => {
      const c = getComputedStyle(d);
      radii.add(c.borderRadius); borders.add(c.borderTopColor); bgs.add(c.backgroundColor);
    });
    const h = [...document.querySelectorAll('h1,h2,h3')].slice(0,6).map(x => x.textContent.trim().slice(0,14)+':'+getComputedStyle(x).fontSize+'/'+getComputedStyle(x).fontWeight);
    return { cards: cards.length, radii: [...radii].slice(0,4), borders: [...borders].slice(0,4), bgs: [...bgs].slice(0,4), headings: h,
      mainBg: main ? getComputedStyle(main).backgroundColor : null };
  });
  console.log(`${label.padEnd(6)} ${JSON.stringify(m)}`);
  await page.screenshot({ path: `.verify/cmp-${tab}.png` });
  await ctx.close();
}
await browser.close();
