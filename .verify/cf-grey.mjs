import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/dns/records',{waitUntil:'domcontentloaded',timeout:60000});
for(let i=0;i<12;i++){ await p.waitForTimeout(3000); const ok=await p.evaluate(()=>/Proxied|DNS only/i.test(document.body.innerText||'')); if(ok){ console.log('页面就绪('+(i+1)*3+'s)'); break; } }
// 探查代理开关
const probe=await p.evaluate(()=>{
  const btns=[...document.querySelectorAll('button,[role="switch"],[role="button"]')];
  const hits=btns.map((x,i)=>({
    i,
    label:(x.getAttribute('aria-label')||'').slice(0,40),
    title:(x.getAttribute('title')||'').slice(0,40),
    text:(x.innerText||'').trim().slice(0,20),
    cls:(x.className||'').slice(0,60),
  })).filter(x=>/proxy|proxy|cloud|dns only|proxied/i.test(x.label+x.title+x.text+x.cls));
  return {total:btns.length, hits: hits.slice(0,10)};
});
console.log('开关探查:', JSON.stringify(probe,null,1).slice(0,700));
await p.screenshot({path:'.verify/cf-dns-page.png'});
await b.close().catch(()=>{});
