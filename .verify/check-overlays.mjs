import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#c8b89a"/><circle cx="60" cy="52" r="26" fill="#f5e6c8"/></svg>';
const IMG = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const DISH = { id:'test-dish-1', name:'黑曜石松露金黄脆薯', category:'snacks', price:28, imageUrl:IMG,
  description:'比利时土豆两次慢炸。', available:true, stock:99,
  remarkPresets:['少放辣','免葱花','免香菜','加辣','免冰'], remarkPresetImages:{少放辣:IMG,免葱花:IMG} };
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
await ctx.addInitScript((d) => { localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d])); localStorage.removeItem('obsidian_coupon_wallet_guide_dismissed'); }, DISH);
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
await sleep(7000);
await page.evaluate(() => {
  const els = [...document.querySelectorAll('button,div,article')].filter(x => (x.textContent||'').includes('黑曜石松露金黄脆薯') && x.getBoundingClientRect().height > 60);
  els[els.length-1]?.click();
});
await sleep(2500);
const res = await page.evaluate(() => {
  const z = document.getElementById('ur-zoom-control');
  const bubble = [...document.querySelectorAll('button')].find(b => (b.textContent||'').includes('优惠券包上线啦'));
  const chip = [...document.querySelectorAll('button')].find(b => (b.textContent||'').trim() === '加辣');
  const cr = chip?.getBoundingClientRect();
  const hit = cr ? document.elementFromPoint(cr.x + cr.width/2, cr.y + cr.height/2) : null;
  return {
    zoomVisible: !!z && getComputedStyle(z).display !== 'none',
    bubbleVisible: !!bubble,
    chipHitTag: hit ? hit.tagName : null,
    chipHitText: hit ? (hit.textContent || '').trim().slice(0, 8) : null,
  };
});
console.log(JSON.stringify(res, null, 1));
await page.screenshot({ path: '.verify/bubble-modal.png' });
await browser.close();
