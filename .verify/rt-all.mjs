import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const dishes = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});

// 设备B：顾客
const ctxB=await b.newContext({viewport:{width:430,height:932}});
const pB=await ctxB.newPage(); const errB=[]; pB.on('pageerror',e=>errB.push(String(e).slice(0,120)));
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_availability_overrides'); localStorage.removeItem('obsidian_truck_business_statuses'); },dishes);
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.waitForTimeout(8000);

// 设备A：商家
const ctxA=await b.newContext({viewport:{width:1600,height:1000}});
const pA=await ctxA.newPage(); const errA=[]; pA.on('pageerror',e=>errA.push(String(e).slice(0,120)));
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_availability_overrides'); },{d:dishes,s:S});
await pA.goto(`${BASE}/index.html?role=merchant&merchantTab=menu`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(12000);

// ===== 测试 1：单条沽清 =====
let n0=await pB.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).length);
let t0=Date.now(); let lat1=null;
await pA.evaluate(()=>{ const x=[...document.querySelectorAll('button')].filter(y=>(y.innerText||'').trim()==='沽清'); if(x[0]) x[0].click(); });
for(let i=0;i<50;i++){ await pB.waitForTimeout(20);
  const n=await pB.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).length);
  if(n>n0){ lat1=Date.now()-t0; console.log(`① 单条沽清跨设备: ${lat1} ms`); break; } }
if(lat1===null) console.log('① 单条沽清: 未更新 ✗');

// ===== 测试 2：一键全沽清 =====
t0=Date.now(); let lat2=null;
await pA.locator('[title="一键全沽清"]').first().click({force:true});
for(let i=0;i<100;i++){ await pB.waitForTimeout(20);
  const n=await pB.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).length);
  if(n>=120){ lat2=Date.now()-t0; console.log(`② 一键全沽清(141条)跨设备: ${lat2} ms，落地 ${n} 条`); break; } }
if(lat2===null) console.log('② 一键全沽清: 未达成 ✗');

// ===== 测试 3：打烊（停靠定位状态按钮）=====
await pA.goto(`${BASE}/index.html?role=merchant&merchantTab=gps`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(10000);
t0=Date.now(); let lat3=null;
const closedBtn=pA.locator('[title="打烊"]').first();
if(await closedBtn.count()){
  await closedBtn.click({force:true});
  for(let i=0;i<100;i++){ await pB.waitForTimeout(20);
    const st=await pB.evaluate(()=>{ const m=JSON.parse(localStorage.getItem('obsidian_truck_business_statuses')||'{}'); const v=Object.values(m)[0]; return v?{isOpen:v.isOpen}:null; });
    if(st && st.isOpen===false){ lat3=Date.now()-t0; console.log(`③ 打烊跨设备: ${lat3} ms，顾客端营业状态 isOpen=false`); break; } }
  if(lat3===null) console.log('③ 打烊: 未同步 ✗');
} else console.log('③ 未找到打烊按钮');

console.log('pageerror A:',errA.length,'B:',errB.length);
await pB.screenshot({path:'.verify/rt-final.png'});
await b.close();
