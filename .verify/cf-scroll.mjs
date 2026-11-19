import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
await p.evaluate(() => {
  const sc = document.querySelector('main') || document.scrollingElement;
  sc.scrollTop = sc.scrollHeight;
  window.scrollTo(0, document.body.scrollHeight);
});
await p.waitForTimeout(2500);
await p.screenshot({ path: '.verify/cf-bottom.png' });
// 找 Import DNS records 区域文本
const t = await p.evaluate(()=>document.body.innerText);
const idx = t.indexOf('Import DNS');
console.log('Import DNS 段落:', idx>=0 ? t.slice(idx, idx+160).replace(/\n+/g,' | ') : '未找到');
