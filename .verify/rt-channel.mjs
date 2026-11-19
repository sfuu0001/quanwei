import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const all = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
// 只放 1 道在售菜，便于观察
const one = [{...all.find(d=>d.id==='dish-1'), available:true, prep:undefined}];
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});

// A：顾客（先开，不动）
const ctxA=await b.newContext({viewport:{width:430,height:932}});
const pA=await ctxA.newPage();
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_availability_overrides'); localStorage.removeItem('obsidian_dish_channel_overrides'); },one);
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(8000);
const aBefore = await pA.evaluate(()=>({cards:document.querySelectorAll('article').length, ch:Object.keys(JSON.parse(localStorage.getItem('obsidian_dish_channel_overrides')||'{}')).length}));
console.log('A·顾客 初始:', JSON.stringify(aBefore));

// B：商家
const ctxB=await b.newContext({viewport:{width:1600,height:1000}});
const pB=await ctxB.newPage();
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_channel_overrides'); },{d:one,s:S});
await pB.goto(`${BASE}/index.html?role=merchant&merchantTab=menu`,{waitUntil:'load',timeout:90000});
await pB.waitForTimeout(12000);
// 找该菜品的「堂食」渠道开关按钮并点击（关闭堂食）
const clicked = await pB.evaluate(()=>{
  const btns=[...document.querySelectorAll('button')].filter(x=>/^堂食/.test((x.innerText||'').trim()));
  if(!btns.length) return {ok:false,count:0, sample:[...document.querySelectorAll('button')].map(b=>(b.innerText||'').trim()).filter(Boolean).slice(0,12)};
  btns[0].click();
  return {ok:true,count:btns.length,txt:(btns[0].innerText||'').trim()};
});
console.log('B·商家 点击渠道开关:', JSON.stringify(clicked));
const t0=Date.now(); let lat=null, detail=null;
for(let i=0;i<100;i++){
  await pA.waitForTimeout(20);
  const s=await pA.evaluate(()=>{
    const ch=JSON.parse(localStorage.getItem('obsidian_dish_channel_overrides')||'{}');
    const k=Object.keys(ch);
    const v=k.length?ch[k[0]]:null;
    return {keys:k.length, val:v, cards:document.querySelectorAll('article').length};
  });
  if(s.keys>0){ lat=Date.now()-t0; detail=s; break; }
}
if(lat!==null) console.log(`A·顾客 渠道覆盖层落地: ${lat} ms →`, JSON.stringify(detail));
else console.log('A·顾客 100 次采样(约2s)内未落地 ✗');
await pA.screenshot({path:'.verify/rt-channel-A.png'});
await b.close();
