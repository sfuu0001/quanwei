import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});
const pA=await b.newContext({viewport:{width:430,height:932}}).then(c=>c.newPage());
const eA=[]; pA.on('pageerror',e=>eA.push(String(e).slice(0,120)));
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(9000);
const before = await pA.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  const t=document.body.innerText||'';
  const first=d.find(x=>x.available!==false)||d[0];
  return {id:first?.id, name:first?.name, price:first?.price, 页面含旧价:t.includes(String(first?.price))};
});
console.log('改价前:', JSON.stringify(before));

const t0=Date.now();
const NEW_PRICE = 777;
await pA.evaluate((np)=>{
  const d = JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  const idx = d.findIndex(x=>x.available!==false) >= 0 ? d.findIndex(x=>x.available!==false) : 0;
  d[idx] = {...d[idx], price: np};
  const ws = new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws');
  ws.onopen=()=>{ ws.send(JSON.stringify({subscribe:'@menu'})); setTimeout(()=>ws.send(JSON.stringify({publishTopic:'@menu',rev:Date.now(),by:'sim',payload:{dishes:d}})),200); };
}, NEW_PRICE);
let lat=null, detail=null;
for(let i=0;i<120;i++){
  await pA.waitForTimeout(20);
  const s=await pA.evaluate((np)=>{
    const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
    return {price:d.find(x=>x.price===np)?np:null, txt:(document.body.innerText||'').includes(String(np))};
  }, NEW_PRICE);
  if(s.price===NEW_PRICE){ lat=Date.now()-t0; detail=s; break; }
}
console.log(lat!==null?`菜品主数据落地: ${lat} ms（storage 价格 ${before.price}→${NEW_PRICE}）`:'未落地 ✗');
console.log('pageerror:', eA.length);
await b.close();
