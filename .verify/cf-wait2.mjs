import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
for (let i=0;i<10;i++){
  await p.waitForTimeout(3000);
  const t = await p.evaluate(()=>document.body.innerText||'');
  if (/Create Certificate|Origin Certificate|Origin Server/i.test(t)) { console.log('已渲染（第 '+(i+1)+' 轮）'); break; }
}
await p.screenshot({ path: '.verify/cf-origin2.png' });
const t=(await p.evaluate(()=>document.body.innerText)).replace(/\n{3,}/g,'\n\n');
const i=t.indexOf('Origin');
console.log('URL:', p.url());
console.log(t.slice(Math.max(0,i-100), i+800));
