import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import WS from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/ws/index.js';

// 1) 起监听
const got=[];
const mon=new WS('ws://8.218.78.55/ws',{headers:{Host:'urbradar.com'}});
await new Promise((res)=>{ mon.on('open',()=>{ mon.send(JSON.stringify({subscribe:'@menu'})); res(); }); setTimeout(res,5000); });
mon.on('message',(m)=>{ try{ const d=JSON.parse(String(m)); if(d.topic==='@menu') got.push({at:Date.now(), by:d.by, n:(d.payload?.dishes||[]).length}); }catch{} });
console.log('监听已启动 @menu');

// 2) 连商家窗口 9334
const b=await chromium.connectOverCDP('http://127.0.0.1:9334',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
console.log('商家窗口:', (await p.evaluate(()=>location.href)).slice(0,60));

// 3) 点第一个「编辑」打开弹窗
const opened=await p.evaluate(()=>{
  const btns=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='编辑');
  if(!btns.length) return false;
  btns[0].click(); return true;
});
console.log('打开编辑弹窗:', opened);
await p.waitForTimeout(3000);

// 4) 改价：找价格输入框
const changed=await p.evaluate(()=>{
  const inputs=[...document.querySelectorAll('input')].filter(i=>/price|价格/i.test((i.name||'')+(i.placeholder||'')+(i.getAttribute('aria-label')||'')));
  let target=inputs[0];
  if(!target){
    // 退化：找 value 是纯数字的输入框
    target=[...document.querySelectorAll('input[type="number"],input[inputmode="decimal"]')][0];
  }
  if(!target) return {ok:false, sample:[...document.querySelectorAll('input')].map(i=>i.type+':'+(i.placeholder||i.name||i.value).slice(0,10)).slice(0,12)};
  const old=target.value;
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  setter.call(target, '99');
  target.dispatchEvent(new Event('input',{bubbles:true}));
  target.dispatchEvent(new Event('change',{bubbles:true}));
  return {ok:true, old, now:target.value, ph:target.placeholder||target.name};
});
console.log('改价输入:', JSON.stringify(changed).slice(0,300));

// 5) 保存
await p.waitForTimeout(800);
const saved=await p.evaluate(()=>{
  const b=[...document.querySelectorAll('button')].find(x=>/保存/.test(x.innerText||''));
  if(b){ b.click(); return b.innerText.trim().slice(0,30); }
  return null;
});
console.log('点保存:', saved);
await p.waitForTimeout(4000);

// 6) 结果
const after=await p.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  return {有99:d.some(x=>x.price===99), 前3:d.slice(0,3).map(x=>x.name+':'+x.price)};
});
console.log('商家端本地:', JSON.stringify(after));
console.log('★ 收到广播数:', got.length, got.length?JSON.stringify(got.slice(0,2)):'（发送端未广播）');
mon.close();
await b.close().catch(()=>{});
process.exit(0);
