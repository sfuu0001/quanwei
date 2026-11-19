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
await pB.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_truck_business_statuses'); },dishes);
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.waitForTimeout(7000);

const ctxA=await b.newContext({viewport:{width:1600,height:1000}});
const pA=await ctxA.newPage();
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_truck_business_statuses'); },{d:dishes,s:S});
await pA.goto(`${BASE}/index.html?role=merchant&merchantTab=gps`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(10000);

const read = ()=>pB.evaluate(()=>{ const m=JSON.parse(localStorage.getItem('obsidian_truck_business_statuses')||'{}'); const v=Object.values(m)[0]; return v?{isOpen:v.isOpen,label:v.statusLabel}:null; });

// 打烊
await pA.evaluate(()=>{ const btns=[...document.querySelectorAll('[title="打烊"]')]; const vis=btns.find(x=>x.offsetParent!==null)||btns[0]; vis && vis.click(); });
let t0=Date.now(); let s1=null;
for(let i=0;i<80;i++){ await pB.waitForTimeout(20); const st=await read(); if(st&&st.isOpen===false){ s1=Date.now()-t0; console.log(`打烊 → 顾客端 ${st.label}，${s1} ms`); break; } }
if(!s1) console.log('打烊未同步 ✗');
await pA.waitForTimeout(1200);

// 开档
await pA.evaluate(()=>{ const btns=[...document.querySelectorAll('[title="营业中"]')]; const vis=btns.find(x=>x.offsetParent!==null)||btns[0]; vis && vis.click(); });
t0=Date.now(); let s2=null;
for(let i=0;i<80;i++){ await pB.waitForTimeout(20); const st=await read(); if(st&&st.isOpen===true){ s2=Date.now()-t0; console.log(`开档 → 顾客端 ${st.label}，${s2} ms`); break; } }
if(!s2) console.log('开档未同步 ✗');
await b.close();
