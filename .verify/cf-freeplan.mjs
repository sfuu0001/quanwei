import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
const btn = p.locator('button', { hasText: /^Select plan$/ }).first();
await btn.click({ timeout: 20000 });
console.log('已选 Free 套餐');
for (let i=0;i<15;i++){
  await p.waitForTimeout(4000);
  const u = p.url();
  if (!u.includes('select-plan')) { console.log('跳转到:', u); break; }
  if (i===14) console.log('仍在 select-plan');
}
await p.waitForTimeout(3000);
await p.screenshot({ path: '.verify/cf-after-plan.png' });
console.log('URL:', p.url());
const t=(await p.evaluate(()=>document.body.innerText)).replace(/\n{2,}/g,'\n');
console.log('--- 文本 ---');
console.log(t.slice(t.indexOf('urbradar.com')>=0?Math.max(0,t.indexOf('urbradar.com')-200):0, 900));
