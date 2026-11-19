import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/network',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
for(let i=0;i<10;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/IPv6/i.test(document.body.innerText||'')); if(ok) break; }
const st=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const i=t.indexOf('IPv6');
  const switches=[...document.querySelectorAll('[role="switch"]')].map(s=>({aria:s.getAttribute('aria-checked'), label:(s.getAttribute('aria-label')||'').slice(0,30)}));
  return {片段:t.slice(Math.max(0,i-100), i+260).replace(/\n{2,}/g,'\n'), switches:switches.slice(0,6)};
});
console.log(st.片段);
console.log('开关:', JSON.stringify(st.switches));
await b.close().catch(()=>{});
