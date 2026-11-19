import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
for (let i=0;i<10;i++){ await p.waitForTimeout(2500); const t=await p.evaluate(()=>document.body.innerText||''); if(/Current encryption mode/.test(t)) break; }
const t = await p.evaluate(()=>document.body.innerText||'');
const m = t.match(/Current encryption mode:\s*([^\n]+)/);
console.log('✅ 当前加密模式:', m? m[1].trim() : '未读到');
await b.close().catch(()=>{});
