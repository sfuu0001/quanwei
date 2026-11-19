import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);

async function doOne(round){
  for(let i=0;i<8;i++){ await p.waitForTimeout(2000); const ok=await p.evaluate(()=>/Proxied/i.test(document.body.innerText||'')); if(ok) break; }
  // 打开第 round+1 个 Edit
  const pos=await p.evaluate((r)=>{
    const btns=[...document.querySelectorAll('button,a')].filter(x=>/^(Edit|编辑)$/i.test((x.innerText||'').trim()));
    if(btns.length<=r) return null;
    const rect=btns[r].getBoundingClientRect();
    return {x:Math.round(rect.x+rect.width/2), y:Math.round(rect.y+rect.height/2), total:btns.length};
  }, round);
  if(!pos) return {ok:false, reason:'无 Edit 按钮'};
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(2500);

  // 切 switch
  const before=await p.evaluate(()=>{ const s=document.querySelector('[role="switch"]'); return s?s.getAttribute('aria-checked'):null; });
  const sw=p.locator('[role="switch"]').first();
  if(!(await sw.count())) return {ok:false, reason:'无 switch'};
  await sw.click({force:true}).catch(async()=>{ await sw.dispatchEvent('click').catch(()=>{}); });
  await p.waitForTimeout(1500);
  const after=await p.evaluate(()=>{ const s=document.querySelector('[role="switch"]'); return s?s.getAttribute('aria-checked'):null; });
  // 保存
  const saved=await p.evaluate(()=>{
    const b=[...document.querySelectorAll('button')].find(x=>/^(Save|保存)$/i.test((x.innerText||'').trim()) && !x.disabled);
    if(b){ b.click(); return true; } return false;
  });
  await p.waitForTimeout(4000);
  return {ok:true, switchBefore:before, switchAfter:after, saved};
}

const r1=await doOne(0);
console.log('记录1:', JSON.stringify(r1));
await p.waitForTimeout(1500);
const st=await p.evaluate(()=>({proxied:(document.body.innerText.match(/Proxied/g)||[]).length, dnsonly:(document.body.innerText.match(/DNS only/g)||[]).length}));
console.log('页面状态:', JSON.stringify(st));
if(st.proxied>0){
  const r2=await doOne(0);
  console.log('记录2:', JSON.stringify(r2));
  const st2=await p.evaluate(()=>({proxied:(document.body.innerText.match(/Proxied/g)||[]).length, dnsonly:(document.body.innerText.match(/DNS only/g)||[]).length}));
  console.log('最终:', JSON.stringify(st2));
}
await b.close().catch(()=>{});
