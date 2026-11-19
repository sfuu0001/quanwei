import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});

// A：顾客端，打开工单 tab
const pA=await b.newContext({viewport:{width:430,height:932}}).then(c=>c.newPage());
const eA=[]; pA.on('pageerror',e=>eA.push(String(e).slice(0,120)));
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(9000);
const base = await pA.evaluate(()=>{
  const o=JSON.parse(localStorage.getItem('obsidian_truck_orders')||'[]');
  return {n:o.length, first:{no:o[0]?.orderNo, st:o[0]?.status}};
});
console.log('A 基线:', JSON.stringify(base));

// 模拟「商家端点了出餐」的广播：写 storage + 发 WS（等价 effect 里 publishDomainChange 的效果）
const t0=Date.now();
await pA.evaluate(()=>{
  const o = JSON.parse(localStorage.getItem('obsidian_truck_orders')||'[]');
  if(!o.length) return;
  o[0] = {...o[0], status:'completed'};
  const payload = { orders: o };
  const ws = new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws');
  ws.onopen = () => {
    // 订阅（模拟接收端已订阅，这里只是为了确保消息路由）
    ws.send(JSON.stringify({ subscribe:'@orders' }));
    setTimeout(()=>ws.send(JSON.stringify({publishTopic:'@orders', rev:Date.now(), by:'sim', payload})), 200);
  };
});
// 注意：A 自己发的广播不会被自己收（服务端广播给所有订阅者，包括自己）—— 实际会收到
let lat=null, detail=null;
for(let i=0;i<120;i++){
  await pA.waitForTimeout(20);
  const s=await pA.evaluate(()=>{
    const o=JSON.parse(localStorage.getItem('obsidian_truck_orders')||'[]');
    return {st:o[0]?.status, txt:(document.body.innerText||'').includes('已完成')||(document.body.innerText||'').includes('已出餐')};
  });
  if(s.st==='completed'){ lat=Date.now()-t0; detail=s; break; }
}
console.log(lat!==null?`WS 直发 → 本地落地: ${lat} ms`:'未落地 ✗');
// 再验证渲染层（顾客端是否重渲染）
await pA.waitForTimeout(800);
const render = await pA.evaluate(()=>{
  const t=document.body.innerText||'';
  return {含已完成:t.includes('已完成')||t.includes('已出餐')||t.includes('待取餐'), 订单页可见:/UR-(DIN|PK|DLV)/.test(t)};
});
console.log('渲染检查:', JSON.stringify(render));
console.log('pageerror:', eA.length); eA.slice(0,2).forEach(x=>console.log('  '+x));
await pA.screenshot({path:'.verify/rt-orders-A.png'});
await b.close();
