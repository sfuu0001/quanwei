import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
for (let i=0;i<12;i++){
  await p.waitForTimeout(3000);
  const has = await p.evaluate(()=>/Create rule|Cache rules let you/i.test(document.body.innerText||''));
  if (has) { console.log('第 '+(i+1)+' 轮已渲染'); break; }
}
await p.screenshot({ path: '.verify/cf-cr2.png' });
const t = await p.evaluate(()=>document.body.innerText||'');
const i = t.indexOf('Cache rules let you');
const j = t.indexOf('Create rule');
console.log('URL:', p.url());
console.log(t.slice(Math.max(0, Math.min(i>=0?i:99999, j>=0?j:99999)-120), 600).replace(/\n{2,}/g,'\n'));
await b.close().catch(()=>{});
