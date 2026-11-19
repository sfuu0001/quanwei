import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<8;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/Proxied/i.test(document.body.innerText||'')); if(ok) break; }
// 找行内 Edit 按钮（hover 才显示）
const edit=await p.evaluate(()=>{
  const btns=[...document.querySelectorAll('button,a')].filter(x=>/^(Edit|编辑)$/i.test((x.innerText||'').trim()));
  const out=btns.map(x=>{ const r=x.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}; });
  return {n:btns.length, pos:out.slice(0,4)};
});
console.log('Edit 按钮:', JSON.stringify(edit));
if(edit.n>0){
  await p.mouse.click(edit.pos[0].x, edit.pos[0].y);
  await p.waitForTimeout(3000);
  const modal=await p.evaluate(()=>{
    const t=document.body.innerText||'';
    const sw=[...document.querySelectorAll('[role="switch"],input[type="checkbox"]')].map(x=>({role:x.getAttribute('role'),checked:x.checked,aria:x.getAttribute('aria-checked')}));
    return {有弹窗:/Proxy status|代理状态/i.test(t), switches:sw.slice(0,4)};
  });
  console.log('编辑弹窗:', JSON.stringify(modal));
}
await b.close().catch(()=>{});
