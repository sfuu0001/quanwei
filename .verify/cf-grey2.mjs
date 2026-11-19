import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<10;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/Proxied/i.test(document.body.innerText||'')); if(ok) break; }
// 定位所有含 "Proxied" 的叶子元素 → 找最近的可点击祖先
const info=await p.evaluate(()=>{
  const leaves=[...document.querySelectorAll('*')].filter(x=>(x.textContent||'').trim()==='Proxied' && x.children.length===0);
  const out=[];
  for(const lf of leaves){
    let el=lf, btn=null;
    for(let k=0;k<8 && el;k++){ if(el.tagName==='BUTTON'){ btn=el; break; } el=el.parentElement; }
    const r=(btn||lf).getBoundingClientRect();
    out.push({clickable:!!btn, x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2), w:Math.round(r.width)});
  }
  return {count:leaves.length, items:out.slice(0,6)};
});
console.log('Proxied 开关:', JSON.stringify(info,null,1).slice(0,600));
await p.screenshot({path:'.verify/cf-dns2.png'});
await b.close().catch(()=>{});
