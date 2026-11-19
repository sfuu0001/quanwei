import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const ctx = b.contexts()[0];
const p = ctx.pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(15000);
const t = await p.evaluate(()=>document.body.innerText||'');
console.log('URL:', p.url());
console.log('长度:', t.length);
// 打印主内容区（跳过侧栏）
const i = t.indexOf('Origin Certificate Installation');
console.log(t.slice(i, i+1200).replace(/\n{2,}/g,'\n'));
await b.close().catch(()=>{});
