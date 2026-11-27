import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const bad = [];
p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace('http://127.0.0.1:3000', '')); });
p.on('pageerror', (e) => bad.push('PAGEERROR ' + e.message));

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load' });
await p.waitForTimeout(2000);

// 开券包
await p.click('#open-promo-btn');
await p.waitForTimeout(600);
const modal = await p.evaluate(() => {
  const m = document.getElementById('promo-modal');
  const tabs = [...m.querySelectorAll('.promo-tab')].map((t) => ({
    text: t.textContent.trim(), hidden: t.classList.contains('hidden'), sel: t.getAttribute('aria-selected'),
  }));
  const act = document.getElementById('panel-activities');
  const cp = document.getElementById('panel-coupons');
  return {
    title: m.querySelector('h2')?.textContent?.trim(),
    tabs,
    actHidden: act.classList.contains('hidden'),
    coupons: cp.children.length,
    couponText: [...cp.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim().slice(0, 46)),
  };
});
console.log('券包 ' + JSON.stringify(modal));
await p.screenshot({ path: '.verify/wired-promo.png' });

// 点领取
const claim = p.locator('#panel-coupons .claim-coupon').first();
if (await claim.count()) {
  await claim.click();
  await p.waitForTimeout(500);
  console.log('领取后 ' + await claim.textContent().then((t) => t.trim()));
}
console.log('HTTP/JS ' + (bad.length ? JSON.stringify(bad.slice(0, 4)) : '无'));
await b.close();
