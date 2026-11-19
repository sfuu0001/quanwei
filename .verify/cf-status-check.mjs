import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const ctx = b.contexts()[0];
const p = ctx.pages().find(x=>x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
p.setDefaultTimeout(20000);
// 先看 overview 的激活状态
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com', { waitUntil: 'domcontentloaded', timeout: 60000 });
let t='';
for (let i=0;i<10;i++){ await p.waitForTimeout(3000); t=await p.evaluate(()=>document.body.innerText||''); if(/Active|Pending|nameserver/i.test(t)) break; }
const i = t.search(/Pending|Active/);
console.log('=== zone 状态 ===');
console.log(t.slice(Math.max(0,i-150), i+400).replace(/\n{2,}/g,'\n'));
// DNS 页的代理状态
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/dns/records', { waitUntil: 'domcontentloaded', timeout: 60000 });
for (let k2=0;k2<10;k2++){ await p.waitForTimeout(3000); const t2=await p.evaluate(()=>document.body.innerText||''); if(/A\s+urbradar|Add record/i.test(t2)) break; }
const rows = await p.evaluate(()=>[...document.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('td')].map(td=>(td.innerText||'').replace(/\s+/g,' ').trim()).join(' | ')).filter(s=>/^\d|urbradar|www/.test(s)).slice(0,6));
console.log('=== DNS 记录行 ===');
rows.forEach(r=>console.log('  '+r.slice(0,120)));
await p.screenshot({ path: '.verify/cf-active-check.png' });
await b.close().catch(()=>{});
