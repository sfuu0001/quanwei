import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import WS from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/ws/index.js';
const got=[];
const mon=new WS('ws://8.218.78.55/ws',{headers:{Host:'urbradar.com'}});
await new Promise((r)=>{ mon.on('open',()=>{ mon.send(JSON.stringify({subscribe:'@menu'})); r(); }); setTimeout(r,5000); });
mon.on('message',(m)=>{ try{ const d=JSON.parse(String(m)); if(d.topic==='@menu') got.push({by:d.by,n:(d.payload?.dishes||[]).length}); }catch{} });

const b=await chromium.connectOverCDP('http://127.0.0.1:9334',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
// 点侧栏「菜品沽清」
const clicked=await p.evaluate(()=>{
  const el=[...document.querySelectorAll('button,a,div')].find(x=>(x.innerText||'').trim()==='菜品沽清');
  if(el){ el.click(); return true; } return false;
});
console.log('点菜品沽清 tab:', clicked);
await p.waitForTimeout(6000);
const info=await p.evaluate(()=>({
  编辑数:[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='编辑').length,
  有管理品类:/管理品类/.test(document.body.innerText||''),
}));
console.log('菜单页状态:', JSON.stringify(info));

if(info.编辑数>0){
  await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='编辑')[0].click(); });
  await p.waitForTimeout(3500);
  const r=await p.evaluate(()=>{
    const ins=[...document.querySelectorAll('input')].filter(i=>!/check|radio/i.test(i.type));
    const priceIn=ins.find(i=>/^\d+(\.\d+)?$/.test(String(i.value||'')) && Number(i.value)>0);
    if(!priceIn) return {ok:false, n:ins.length, vals:ins.slice(0,8).map(i=>i.value)};
    const old=priceIn.value;
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
    setter.call(priceIn,'99');
    priceIn.dispatchEvent(new Event('input',{bubbles:true}));
    priceIn.dispatchEvent(new Event('change',{bubbles:true}));
    return {ok:true, old};
  });
  console.log('改价:', JSON.stringify(r));
  await p.waitForTimeout(1200);
  const saved=await p.evaluate(()=>{ const btn=[...document.querySelectorAll('button')].find(x=>/保存/.test(x.innerText||'')); if(btn){btn.click();return btn.innerText.trim().slice(0,26);} return null; });
  console.log('保存:', saved);
  await p.waitForTimeout(5000);
  const after=await p.evaluate(()=>{ const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]'); return {有99:d.some(x=>x.price===99)}; });
  console.log('本地生效:', JSON.stringify(after));
}
console.log('★ 收到广播:', got.length, JSON.stringify(got.slice(0,3)));
mon.close(); await b.close().catch(()=>{}); process.exit(0);
