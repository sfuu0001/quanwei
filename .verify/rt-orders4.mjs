import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});
const pA=await b.newContext({viewport:{width:430,height:932}}).then(c=>c.newPage());
const eA=[]; pA.on('pageerror',e=>eA.push(String(e).slice(0,120)));
await pA.goto(`${BASE}/index.html?tab=orders`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(8000);
// 切到工单 tab
const tab = await pA.evaluate(()=>{
  const m=[...document.querySelectorAll('button,a,div')].filter(x=>(x.innerText||'').trim()==='工单');
  if(m.length){ m[m.length-1].click(); return true; }
  return false;
});
await pA.waitForTimeout(3000);
const before = await pA.evaluate(()=>{ const t=document.body.innerText||''; return {有工单页:/工单|订单/.test(t), 含UR:/UR-/.test(t), len:t.length}; });
console.log('A 切工单:', JSON.stringify({tab, ...before}));

const t0=Date.now();
await pA.evaluate(()=>{
  const o = JSON.parse(localStorage.getItem('obsidian_truck_orders')||'[]');
  if(!o.length) return;
  const target = o.find(x=>x.status==='cooking') || o[0];
  target.status = 'ready_for_pickup';
  target.statusText = '待取餐(已出餐)';
  const ws = new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws');
  ws.onopen=()=>{ ws.send(JSON.stringify({subscribe:'@orders'})); setTimeout(()=>ws.send(JSON.stringify({publishTopic:'@orders',rev:Date.now(),by:'sim',payload:{orders:o}})),200); };
});
let lat=null;
for(let i=0;i<120;i++){
  await pA.waitForTimeout(20);
  const hit = await pA.evaluate(()=>{ const t=document.body.innerText||''; return /待取餐|已出餐|ready_for_pickup/i.test(t); });
  if(hit){ lat=Date.now()-t0; break; }
}
console.log(lat!==null?`A 工单页 UI 更新: ${lat} ms`:'A 工单页 UI 未更新 ✗');
console.log('pageerror:', eA.length);
await pA.screenshot({path:'.verify/rt-orders-UI.png'});
await b.close();
