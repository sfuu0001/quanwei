import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/dns/records',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
for(let i=0;i<10;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/Proxied|DNS only/i.test(document.body.innerText||'')); if(ok) break; }
const rows=await p.evaluate(()=>{
  const out=[];
  // 抓每行的类型/名称/IP/代理状态
  document.querySelectorAll('[role="row"],tr').forEach(tr=>{
    const t=(tr.innerText||'').replace(/\n/g,' | ').trim();
    if(t && /urbradar|Proxied|DNS only/.test(t)) out.push(t.slice(0,110));
  });
  return [...new Set(out)].slice(0,8);
});
console.log('当前记录:');
rows.forEach(r=>console.log('  '+r));
await b.close().catch(()=>{});
