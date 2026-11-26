import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mk = (w, h, c1, c2) => 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${c1}"/><circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/3}" fill="${c2}"/></svg>`).toString('base64');
// 竖图（3:4）与方图，模拟真实菜品图
const PORTRAIT = mk(600, 800, '#2b2420', '#c8a05a');
const SQUARE = mk(800, 800, '#1f2421', '#8fae7d');
const DISH = { id:'d1', name:'黑曜石松露金黄脆薯', category:'snacks', price:28, imageUrl:PORTRAIT,
  galleryImages:[{ url: SQUARE, label:'俯拍方图' }],
  description:'比利时土豆两次慢炸金黄酥脆。', available:true, stock:99 };
const browser = await chromium.launch({ executablePath: EXE, headless: true });
for (const [w, h, tag] of [[430, 932, 'mobile'], [1440, 900, 'desk']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d])); localStorage.setItem('obsidian_coupon_wallet_guide_dismissed','1'); }, DISH);
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
  await sleep(6500);
  await page.evaluate(() => {
    const els = [...document.querySelectorAll('button,div,article')].filter(x => (x.textContent||'').includes('黑曜石松露金黄脆薯') && x.getBoundingClientRect().height > 60);
    els[els.length-1]?.click();
  });
  await sleep(2500);
  // 只截弹层（含大图）
  const box = await page.evaluate(() => {
    const d = document.querySelector('[aria-modal="true"]');
    const panel = d ? d.querySelector('div.bg-white') : null;
    const r = (panel || d)?.getBoundingClientRect();
    return r ? { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, 560) } : null;
  });
  if (box) await page.screenshot({ path: `.verify/hero-${tag}.png`, clip: box });
  // 量大图容器
  console.log(tag + ' ' + JSON.stringify(await page.evaluate(() => {
    const img = document.querySelector('[aria-modal="true"] img');
    if (!img) return null;
    const wrap = img.closest('[aria-roledescription="carousel"]');
    const ir = img.getBoundingClientRect(); const wr = wrap.getBoundingClientRect();
    return { imgW: Math.round(ir.width), imgH: Math.round(ir.height), wrapW: Math.round(wr.width), wrapH: Math.round(wr.height),
      fillW: Math.round((ir.width / wr.width) * 100) + '%', objectFit: getComputedStyle(img).objectFit };
  })));
  // 点大图 → 全屏查看
  const zoom = await page.evaluate(() => {
    const img = document.querySelector('[aria-modal="true"] img');
    if (!img) return { ok: false };
    const r = img.getBoundingClientRect();
    img.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
    return { ok: true };
  });
  await sleep(700);
  const lightbox = await page.evaluate(() => !!document.querySelector('[aria-label*="大图查看"]'));
  console.log(tag + '_LIGHTBOX=' + lightbox + ' click=' + JSON.stringify(zoom));
  if (lightbox) await page.screenshot({ path: `.verify/hero-${tag}-zoom.png` });
  await ctx.close();
}
await browser.close();
