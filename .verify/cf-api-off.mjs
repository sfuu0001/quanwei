import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/network',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
await p.waitForTimeout(5000);

const ZONE='a94f91dd157f1780941b2d2eb3344412';
const r=await p.evaluate(async (zone)=>{
  const out={};
  // 1) 先读当前设置
  try{
    const g=await fetch(`/api/v4/zones/${zone}/settings/ipv6`,{credentials:'include',headers:{'accept':'application/json'}});
    out.readStatus=g.status;
    out.read=await g.json().catch(()=>null);
  }catch(e){ out.readErr=String(e).slice(0,80); }
  // 2) 尝试关闭
  try{
    const s=await fetch(`/api/v4/zones/${zone}/settings/ipv6`,{
      method:'PATCH', credentials:'include',
      headers:{'content-type':'application/json','accept':'application/json'},
      body: JSON.stringify({value:'off'}),
    });
    out.patchStatus=s.status;
    out.patch=await s.json().catch(()=>null);
  }catch(e){ out.patchErr=String(e).slice(0,80); }
  return out;
}, ZONE);
console.log(JSON.stringify(r,null,1).slice(0,900));
await b.close().catch(()=>{});
