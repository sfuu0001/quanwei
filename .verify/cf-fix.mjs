import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);

async function toggleRowWithProxied(){
  const st0=await p.evaluate(()=>({pr:(document.body.innerText.match(/Proxied/g)||[]).length, dn:(document.body.innerText.match(/DNS only/g)||[]).length}));
  if(st0.pr===0) return {done:true, st:st0};

  // 找到含 "Proxied" 的行，取该行 Edit 按钮坐标
  const pos=await p.evaluate(()=>{
    // 找 Proxied 叶子元素的祖先行容器
    const leaf=[...document.querySelectorAll('*')].find(x=>(x.textContent||'').trim()==='Proxied' && x.children.length===0);
    if(!leaf) return null;
    let row=leaf;
    for(let i=0;i<10 && row;i++){
      // CF 的行是 role=row 或带特定结构
      if(row.getAttribute && (row.getAttribute('role')==='row' || row.tagName==='TR')) break;
      row=row.parentElement;
    }
    const scope = row && row.getAttribute && (row.getAttribute('role')==='row'||row.tagName==='TR') ? row : leaf.parentElement?.parentElement?.parentElement?.parentElement;
    if(!scope) return null;
    const btn=[...scope.querySelectorAll('button,a')].find(x=>/^(Edit|编辑)$/i.test((x.innerText||'').trim()));
    if(!btn) return null;
    const r=btn.getBoundingClientRect();
    return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)};
  });
  if(!pos) return {done:false, reason:'未定位到含 Proxied 行的 Edit'};

  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(2500);
  const before=await p.evaluate(()=>{ const s=document.querySelector('[role="switch"]'); return s?s.getAttribute('aria-checked'):null; });
  if(before!=='true'){ // 打开的不是目标行，关闭弹窗
    await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
    return {done:false, reason:'打开的开关不是 true（当前 '+before+'）'};
  }
  await p.locator('[role="switch"]').first().click({force:true}).catch(()=>{});
  await p.waitForTimeout(1200);
  const ok=await p.evaluate(()=>{
    const b=[...document.querySelectorAll('button')].find(x=>/^(Save|保存)$/i.test((x.innerText||'').trim()) && !x.disabled);
    if(b){ b.click(); return true; } return false;
  });
  await p.waitForTimeout(4000);
  const st1=await p.evaluate(()=>({pr:(document.body.innerText.match(/Proxied/g)||[]).length, dn:(document.body.innerText.match(/DNS only/g)||[]).length}));
  return {done:false, switched:true, saved:ok, st:st1};
}

for(let i=0;i<4;i++){
  const r=await toggleRowWithProxied();
  console.log(`第 ${i+1} 轮:`, JSON.stringify(r));
  if(r.done) break;
  await p.waitForTimeout(1500);
}
const final=await p.evaluate(()=>({proxied:(document.body.innerText.match(/Proxied/g)||[]).length, dnsonly:(document.body.innerText.match(/DNS only/g)||[]).length}));
console.log('最终状态:', JSON.stringify(final));
await b.close().catch(()=>{});
