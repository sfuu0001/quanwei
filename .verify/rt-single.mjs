import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const dishes = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});
const ctxB=await b.newContext({viewport:{width:430,height:932}});
const pB=await ctxB.newPage();
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes', JSON.stringify(d)); localStorage.removeItem('obsidian_dish_availability_overrides'); }, dishes);
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.waitForTimeout(8000);
const cardsBefore = await pB.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).length);
console.log('B 初始覆盖层键数:', cardsBefore);

const ctxA=await b.newContext({viewport:{width:1600,height:1000}});
const pA=await ctxA.newPage();
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_availability_overrides'); },{d:dishes,s:S});
await pA.goto(`${BASE}/index.html?role=merchant&merchantTab=menu`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(12000);
// 找单条「沽清」按钮（非一键全沽清）
const clicked = await pA.evaluate(()=>{
  const btns=[...document.querySelectorAll('button')].filter(x=>[title=>0].length && (x.innerText||'').trim()==='沽清');
  if(!btns.length) return false;
  btns[0].click(); return true;
});
console.log('A 单条沽清点击:', clicked);
const t0=Date.now(); let lat=null;
for(let i=0;i<60;i++){
  await pB.waitForTimeout(20);
  const n=await pB.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).length);
  if(n>cardsBefore){ lat=Date.now()-t0; console.log('B 覆盖层落地:', cardsBefore,'→',n, '条 ｜延迟', lat,'ms'); break; }
}
if(lat===null) console.log('B 2 秒内未更新 ✗');
await b.close();
