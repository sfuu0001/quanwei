import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import WS from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/ws/index.js';

// 起监听
const got=[];
const mon=new WS('ws://8.218.78.55/ws',{headers:{Host:'urbradar.com'}});
await new Promise((r)=>{ mon.on('open',()=>{ mon.send(JSON.stringify({subscribe:'@menu'})); r(); }); setTimeout(r,5000); });
mon.on('message',(m)=>{ try{ const d=JSON.parse(String(m)); if(d.topic==='@menu') got.push({by:d.by,n:(d.payload?.dishes||[]).length}); }catch{} });
console.log('监听 @menu 已启动');

const b=await chromium.connectOverCDP('http://127.0.0.1:9334',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
// 刷新拿到新版本
await p.evaluate(()=>location.reload());
console.log('已触发刷新，等待加载...');
for(let i=0;i<40;i++){
  await p.waitForTimeout(3000);
  const ok=await p.evaluate(()=>document.readyState==='complete' && (document.body.innerText||'').length>2000).catch(()=>false);
  if(ok){ console.log('加载完成（'+(i+1)*3+'s）'); break; }
}
// 找「编辑」按钮
const info=await p.evaluate(()=>{
  const btns=[...document.querySelectorAll('button')];
  const edit=btns.filter(x=>(x.innerText||'').trim()==='编辑');
  return {总按钮:btns.length, 编辑数:edit.length, 页面:(document.body.innerText||'').slice(0,60).replace(/\n/g,' | ')};
});
console.log('页面状态:', JSON.stringify(info).slice(0,300));
if(info.编辑数>0){
  await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='编辑')[0].click(); });
  await p.waitForTimeout(3000);
  const modal=await p.evaluate(()=>{
    const ins=[...document.querySelectorAll('input')];
    const priceIn=ins.find(i=>{ const v=String(i.value||''); return /^\d+(\.\d+)?$/.test(v) && Number(v)>0 && !i.type.includes('check') && !i.type.includes('radio'); });
    if(!priceIn) return {ok:false, inputs:ins.length};
    const old=priceIn.value;
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
    setter.call(priceIn,'99');
    priceIn.dispatchEvent(new Event('input',{bubbles:true}));
    priceIn.dispatchEvent(new Event('change',{bubbles:true}));
    return {ok:true, old, now:priceIn.value};
  });
  console.log('改价:', JSON.stringify(modal));
  await p.waitForTimeout(1000);
  const saved=await p.evaluate(()=>{ const btn=[...document.querySelectorAll('button')].find(x=>/保存/.test(x.innerText||'')); if(btn){btn.click();return btn.innerText.trim().slice(0,24);} return null; });
  console.log('保存:', saved);
  await p.waitForTimeout(4000);
  const after=await p.evaluate(()=>{ const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]'); return {有99:d.some(x=>x.price===99)}; });
  console.log('本地:', JSON.stringify(after));
}
console.log('★ 收到广播:', got.length, got.length?JSON.stringify(got.slice(0,3)):'（无）');
mon.close(); await b.close().catch(()=>{}); process.exit(0);
