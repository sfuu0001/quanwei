import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SESSION = { isLoggedIn:true, phone:'13800000000', staffId:'s1', staffNo:'M001', name:'店长', role:'manager', roleTitle:'店长',
  permissions:['menu:status_toggle','menu:price_edit','supply:order'], loginAt: Date.now() };
const browser = await chromium.launch({ executablePath: EXE, headless: true });
for (const tab of ['marketing','gps']) {
  const ctx = await browser.newContext({ viewport:{width:1440,height:900} });
  await ctx.addInitScript(({s,t}) => {
    localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
    localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify(t));
  }, {s:SESSION, t:tab});
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:3000/?role=merchant', { waitUntil:'domcontentloaded' });
  await sleep(6500);
  const leaks = await page.evaluate(() => {
    const targets = ['rgb(167, 243, 208)','rgb(16, 185, 129)','rgb(244, 244, 242)'];
    const out = [];
    document.querySelectorAll('*').forEach((el) => {
      const c = getComputedStyle(el);
      const hits = targets.filter((t) => c.borderTopColor === t || c.backgroundColor === t);
      if (hits.length) out.push({
        hit: hits.join('|'),
        cls: String(el.className).slice(0, 120),
        txt: (el.textContent || '').trim().slice(0, 24),
      });
    });
    return out.slice(0, 6);
  });
  console.log(`\n=== ${tab} ===`);
  leaks.forEach(l => console.log(' ', l.hit, '|', l.cls, '|', l.txt));
  await ctx.close();
}
await browser.close();
