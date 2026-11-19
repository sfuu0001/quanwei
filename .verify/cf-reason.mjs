import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/network',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
for(let i=0;i<8;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/IPv6 Compatibility/i.test(document.body.innerText||'')); if(ok) break; }
const info=await p.evaluate(()=>{
  const s=document.querySelectorAll('[role="switch"]')[0];
  if(!s) return {err:'no switch'};
  // 往上找包含说明的容器
  let box=s;
  for(let i=0;i<6 && box;i++){ if((box.innerText||'').length>60) break; box=box.parentElement; }
  return {
    disabled: s.disabled,
    ariaDisabled: s.getAttribute('aria-disabled'),
    tabIndex: s.tabIndex,
    surrounding: (box?.innerText||'').replace(/\n+/g,' | ').slice(0,320),
  };
});
console.log(JSON.stringify(info,null,1).slice(0,700));
await b.close().catch(()=>{});
