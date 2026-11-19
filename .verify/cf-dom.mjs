import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<8;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/Proxied/i.test(document.body.innerText||'')); if(ok) break; }
const dom=await p.evaluate(()=>{
  const leaf=[...document.querySelectorAll('*')].find(x=>(x.textContent||'').trim()==='Proxied' && x.children.length===0);
  if(!leaf) return {err:'未找到'};
  const chain=[];
  let el=leaf;
  for(let i=0;i<6 && el;i++){
    const r=el.getBoundingClientRect();
    chain.push({
      tag:el.tagName,
      role:el.getAttribute('role')||'',
      cls:(el.className||'').toString().slice(0,70),
      rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
      childCount:el.children.length,
    });
    el=el.parentElement;
  }
  // 该行是否有 switch/button
  const row=chain.find(c=>c.tag==='TR');
  return {chain, rowFound:!!row};
});
console.log(JSON.stringify(dom,null,1).slice(0,1200));
await b.close().catch(()=>{});
