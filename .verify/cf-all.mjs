import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<10;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/Edit/i.test(document.body.innerText||'')); if(ok) break; }
const all=await p.evaluate(()=>{
  const out=[];
  document.querySelectorAll('[role="row"],tr').forEach(tr=>{
    const cells=[...tr.querySelectorAll('[role="cell"],td')].map(c=>(c.innerText||'').replace(/\n/g,' ').trim()).filter(Boolean);
    if(cells.length>=3) out.push(cells.join(' | '));
  });
  return [...new Set(out)].slice(0,10);
});
console.log('全部记录行:');
all.forEach(r=>console.log('  '+r));
await b.close().catch(()=>{});
