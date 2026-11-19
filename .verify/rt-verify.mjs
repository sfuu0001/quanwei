import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const dishes = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});

// ===== 设备 B：顾客手机（先开，保持不动）=====
const ctxB=await b.newContext({viewport:{width:430,height:932}});
const pB=await ctxB.newPage();
const errB=[]; pB.on('pageerror',e=>errB.push(String(e).slice(0,120)));
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes', JSON.stringify(d)); localStorage.removeItem('obsidian_dish_availability_overrides'); }, dishes);
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.waitForTimeout(9000);
const bBefore = await pB.evaluate(()=>({cards:document.querySelectorAll('article').length, txt:(document.body.innerText||'').length}));
console.log('【设备B·顾客】初始:', JSON.stringify(bBefore));

// ===== 设备 A：商家电脑 =====
const ctxA=await b.newContext({viewport:{width:1600,height:1000}});
const pA=await ctxA.newPage();
const errA=[]; pA.on('pageerror',e=>errA.push(String(e).slice(0,120)));
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_availability_overrides'); },{d:dishes,s:S});
await pA.goto(`${BASE}/index.html?role=merchant&merchantTab=menu`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(12000);
console.log('【设备A·商家】沽清按钮:', await pA.locator('[title="一键全沽清"]').count());

// ===== 操作：A 一键全沽清，测量 B 的更新时间 =====
const t0 = Date.now();
await pA.locator('[title="一键全沽清"]').first().click({force:true});
let latency = null;
for (let i=0;i<100;i++){           // 最多 10 秒，50ms 采样
  await pB.waitForTimeout(50);
  const now = await pB.evaluate(()=>({cards:document.querySelectorAll('article').length, ov:Object.keys(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).length}));
  if (now.ov > 0 || now.cards !== bBefore.cards) { latency = Date.now()-t0; console.log('【设备B】检测到变化:', JSON.stringify(now), '耗时', latency, 'ms'); break; }
}
if (latency===null) console.log('【设备B】10 秒内未检测到变化 ✗');
console.log('pageerror A:', errA.length, '｜ B:', errB.length);
errA.slice(0,2).forEach(e=>console.log('  A:',e));
errB.slice(0,2).forEach(e=>console.log('  B:',e));
await pB.screenshot({path:'.verify/rt-deviceB.png'});
await b.close();
