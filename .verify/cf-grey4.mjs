import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<8;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/Proxied/i.test(document.body.innerText||'')); if(ok) break; }

async function toggleFirst(){
  const before=await p.evaluate(()=>({pr:(document.body.innerText.match(/Proxied/g)||[]).length, dn:(document.body.innerText.match(/DNS only/g)||[]).length}));
  // 找到 span:Proxied 的父 div（可点区域），用元素点击
  const target=p.locator('div:has(> span:text-is("Proxied"))').first();
  const n=await target.count();
  if(!n) return {ok:false, reason:'未定位到可点区域', before};
  await target.scrollIntoViewIfNeeded().catch(()=>{});
  await target.click({ force:true, timeout:8000 }).catch(async()=>{ await target.dispatchEvent('click').catch(()=>{}); });
  await p.waitForTimeout(3000);
  const after=await p.evaluate(()=>({pr:(document.body.innerText.match(/Proxied/g)||[]).length, dn:(document.body.innerText.match(/DNS only/g)||[]).length}));
  return {ok:true, before, after};
}

const r1=await toggleFirst();
console.log('第一次点击:', JSON.stringify(r1));
const r2=await toggleFirst();
console.log('第二次点击:', JSON.stringify(r2));
await b.close().catch(()=>{});
