import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const all = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
const one = [{...all.find(d=>d.id==='dish-1'), available:true}];
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});
const ctxA=await b.newContext({viewport:{width:430,height:932}});
const pA=await ctxA.newPage();
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_channel_overrides'); localStorage.removeItem('obsidian_dish_availability_overrides'); },one);
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(8000);
const before = await pA.evaluate(()=>({cards:document.querySelectorAll('article').length, txt:(document.body.innerText||'').includes('炭烤和牛')}));
console.log('A 初始:', JSON.stringify(before));

const ctxB=await b.newContext({viewport:{width:1600,height:1000}});
const pB=await ctxB.newPage();
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_channel_overrides'); },{d:one,s:S});
await pB.goto(`${BASE}/index.html?role=merchant&merchantTab=menu`,{waitUntil:'load',timeout:90000});
await pB.waitForTimeout(12000);
// 点单条「沽清」（矩阵里的沽清按钮，非一键全沽清）
const clicked = await pB.evaluate(()=>{
  const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='沽清');
  if(!b.length) return {ok:false,n:0};
  b[0].click(); return {ok:true,n:b.length};
});
console.log('B 点单条沽清:', JSON.stringify(clicked));
const t0=Date.now(); let lat=null,detail=null;
for(let i=0;i<100;i++){
  await pA.waitForTimeout(20);
  const s=await pA.evaluate(()=>({cards:document.querySelectorAll('article').length, av:localStorage.getItem('obsidian_dish_availability_overrides')}));
  if(s.av || s.cards!==before.cards){ lat=Date.now()-t0; detail=s; break; }
}
if(lat!==null) console.log(`A 顾客端更新: ${lat} ms →`, JSON.stringify(detail));
else console.log('A 未更新 ✗');
await pA.screenshot({path:'.verify/rt-avail-A.png'});
await b.close();
