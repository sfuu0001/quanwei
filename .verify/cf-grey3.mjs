import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<10;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/Proxied/i.test(document.body.innerText||'')); if(ok) break; }

// 点第一个 Proxied
await p.mouse.click(859, 617);
await p.waitForTimeout(3500);
let st=await p.evaluate(()=>({proxied:(document.body.innerText.match(/Proxied/g)||[]).length, dnsonly:(document.body.innerText.match(/DNS only/g)||[]).length}));
console.log('点第一处后:', JSON.stringify(st));

// 重新定位剩余 Proxied（坐标可能位移）
const pos=await p.evaluate(()=>{
  const leaves=[...document.querySelectorAll('*')].filter(x=>(x.textContent||'').trim()==='Proxied' && x.children.length===0);
  return leaves.map(lf=>{ const r=lf.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}; });
});
console.log('剩余 Proxied 位置:', JSON.stringify(pos));
if(pos.length){
  await p.mouse.click(pos[0].x, pos[0].y);
  await p.waitForTimeout(3500);
  st=await p.evaluate(()=>({proxied:(document.body.innerText.match(/Proxied/g)||[]).length, dnsonly:(document.body.innerText.match(/DNS only/g)||[]).length}));
  console.log('点第二处后:', JSON.stringify(st));
}
await b.close().catch(()=>{});
