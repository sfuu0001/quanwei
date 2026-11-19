import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<8;i++){ await p.waitForTimeout(2000); const ok=await p.evaluate(()=>/IPv6 Compatibility/i.test(document.body.innerText||'')); if(ok) break; }
const pos=await p.evaluate(()=>{
  const s=document.querySelectorAll('[role="switch"]')[0];
  if(!s) return null;
  s.scrollIntoView({block:'center'});
  const r=s.getBoundingClientRect();
  return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2), w:Math.round(r.width), h:Math.round(r.height)};
});
console.log('开关位置:', JSON.stringify(pos));
if(pos){
  await p.mouse.move(pos.x, pos.y);
  await p.waitForTimeout(500);
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(4000);
  const after=await p.evaluate(()=>document.querySelectorAll('[role="switch"]')[0]?.getAttribute('aria-checked'));
  console.log('点击后:', after);
}
await b.close().catch(()=>{});
