import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});

// A：顾客（先启动，拿到订单基线）
const ctxA=await b.newContext({viewport:{width:430,height:932}});
const pA=await ctxA.newPage(); const eA=[]; pA.on('pageerror',e=>eA.push(String(e).slice(0,120)));
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(9000);
const orders0 = await pA.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_truck_orders')||'[]'));
console.log('A 基线订单数:', orders0.length, '｜ 样例状态:', JSON.stringify(orders0.slice(0,3).map(o=>({id:o.id,no:o.orderNo,st:o.status}))));

// B：商家（注入同一份订单）
const ctxB=await b.newContext({viewport:{width:1600,height:1000}});
const pB=await ctxB.newPage(); const eB=[]; pB.on('pageerror',e=>eB.push(String(e).slice(0,120)));
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.evaluate(({o,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_orders',JSON.stringify(o)); },{o:orders0,s:S});
await pB.goto(`${BASE}/index.html?role=merchant&merchantTab=orders`,{waitUntil:'load',timeout:90000});
await pB.waitForTimeout(12000);
const beforeB = await pB.evaluate(()=>{ const o=JSON.parse(localStorage.getItem('obsidian_truck_orders')||'[]'); return o.slice(0,2).map(x=>({no:x.orderNo,st:x.status})); });
console.log('B 商家订单(前2):', JSON.stringify(beforeB));

// B 点一个「出餐/完成」类按钮
const clicked = await pB.evaluate(()=>{
  const btns=[...document.querySelectorAll('button')].filter(x=>/出餐|完成|接单|开始制作|制作/.test((x.innerText||'').trim()));
  if(!btns.length) return {ok:false, sample:[...document.querySelectorAll('button')].map(y=>(y.innerText||'').trim()).filter(Boolean).slice(0,15)};
  btns[0].click(); return {ok:true, txt:(btns[0].innerText||'').trim(), n:btns.length};
});
console.log('B 点击:', JSON.stringify(clicked).slice(0,260));

// A 观察订单状态变化
const t0=Date.now(); let lat=null, detail=null;
for(let i=0;i<120;i++){
  await pA.waitForTimeout(20);
  const s=await pA.evaluate(()=>{ const o=JSON.parse(localStorage.getItem('obsidian_truck_orders')||'[]'); return o.slice(0,3).map(x=>({no:x.orderNo,st:x.status})); });
  const changed = JSON.stringify(s)!==JSON.stringify(orders0.slice(0,3).map(o=>({no:o.orderNo,st:o.status})));
  if(changed){ lat=Date.now()-t0; detail=s; break; }
}
if(lat!==null) console.log(`A 顾客端订单更新: ${lat} ms →`, JSON.stringify(detail));
else console.log('A 订单 2.4s 内未更新 ✗');
console.log('pageerror A:',eA.length,'B:',eB.length);
await b.close();
