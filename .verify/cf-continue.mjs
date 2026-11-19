import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
const btn = p.locator('button', { hasText: /^Continue$/ }).last();
await btn.click({ timeout: 20000 });
console.log('已点 Continue，等待处理...');
for (let i=0;i<12;i++){
  await p.waitForTimeout(4000);
  const u = p.url();
  const t = (await p.evaluate(()=>document.body.innerText)).replace(/\s+/g,' ');
  if (u.includes('/dns') || u.includes('/overview') || /Select a plan|Choose a plan|Free/.test(t)) {
    console.log('第 '+(i+1)+' 轮 URL:', u);
    break;
  }
  if (i===11) console.log('超时，当前 URL:', u);
}
await p.screenshot({ path: '.verify/cf-after-continue.png' });
console.log('URL:', p.url());
console.log('--- 文本 ---');
console.log(((await p.evaluate(()=>document.body.innerText))||'').replace(/\n{2,}/g,'\n').slice(0, 700));
