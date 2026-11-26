import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mk = (w,h,c1,c2) => 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${c1}"/><circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/3}" fill="${c2}"/></svg>`).toString('base64');
const DISH = { id:'d1', name:'黑曜石松露金黄脆薯', category:'snacks', price:28, imageUrl:mk(600,800,'#2b2420','#c8a05a'),
  galleryImages:[{ url: mk(800,800,'#1f2421','#8fae7d'), label:'俯拍方图' }], description:'x', available:true, stock:99 };
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
await ctx.addInitScript((d) => { localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d])); localStorage.setItem('obsidian_coupon_wallet_guide_dismissed','1'); }, DISH);
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
await sleep(6500);
await page.evaluate(() => {
  const els = [...document.querySelectorAll('button,div,article')].filter(x => (x.textContent||'').includes('黑曜石松露金黄脆薯') && x.getBoundingClientRect().height > 60);
  els[els.length-1]?.click();
});
await sleep(2200);
await page.evaluate(() => {
  const img = document.querySelector('[aria-modal="true"] img');
  img?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});
await sleep(700);
console.log(JSON.stringify(await page.evaluate(() => {
  const lb = document.querySelector('[aria-label*="大图查看"]');
  if (!lb) return { open: false };
  const cs = getComputedStyle(lb);
  const img = lb.querySelector('img');
  const ir = img?.getBoundingClientRect();
  return {
    open: true,
    bg: cs.backgroundColor,
    z: cs.zIndex,
    imgBox: ir ? Math.round(ir.width) + 'x' + Math.round(ir.height) : null,
    imgClass: img?.className,
    overlayOpacity: cs.opacity,
    overlayFilter: cs.filter,
    parentId: lb.parentElement?.id || lb.parentElement?.tagName,
    ancestors: (() => { const out=[]; let e=lb.parentElement; let n=0; while(e && n<5){const c=getComputedStyle(e); out.push((e.id||e.tagName)+':'+c.opacity+'/'+c.filter); e=e.parentElement; n++;} return out; })(),
    hitAtText: (() => { const el=document.elementFromPoint(215, 780); return el ? (el.id||el.tagName)+'.'+String(el.className).slice(0,30) : null; })(),
    viewport: window.innerWidth + 'x' + window.innerHeight,
  };
}), null, 1));
await page.screenshot({ path: '.verify/lightbox-final.png' });
await browser.close();
