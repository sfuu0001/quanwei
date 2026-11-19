import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
for (let i=0;i<10;i++){ await p.waitForTimeout(2500); const t=await p.evaluate(()=>document.body.innerText||''); if(/Cache Rules|Create rule/.test(t)) break; }
const t = await p.evaluate(()=>document.body.innerText||'');
const i = t.indexOf('Cache Rules');
console.log('URL:', p.url());
console.log(t.slice(Math.max(0,i), i+700).replace(/\n{2,}/g,'\n'));
await b.close().catch(()=>{});
