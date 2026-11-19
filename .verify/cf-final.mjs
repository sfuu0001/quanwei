import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
for (let i=0;i<10;i++){ await p.waitForTimeout(3000); const t=await p.evaluate(()=>document.body.innerText||''); if(/Complete your nameserver|Pending|nameserver/i.test(t)) break; }
await p.screenshot({ path: '.verify/cf-status.png' });
const t = (await p.evaluate(()=>document.body.innerText||'')).replace(/\n{2,}/g,'\n');
const i = t.search(/Complete your nameserver|Pending Nameserver|nameserver/i);
console.log('URL:', p.url());
console.log(t.slice(Math.max(0,i-300), i+700));
const ns = [...new Set((await p.evaluate(()=>document.body.innerHTML)).match(/[a-z0-9-]+\.ns\.cloudflare\.com/gi)||[])];
console.log('\nNS:', JSON.stringify(ns));
await b.close().catch(()=>{});
