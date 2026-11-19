import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
// 顾客端
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const e1=[]; p.on('pageerror',e=>e1.push(String(e).slice(0,110)));
const t0=Date.now();
await p.goto('https://urbradar.com/',{waitUntil:'load',timeout:90000});
const ms=Date.now()-t0;
const cust=await p.evaluate(()=>({nodes:document.querySelectorAll('#root *').length, fcp:Math.round((performance.getEntriesByType('paint').find(x=>x.name==='first-contentful-paint')||{}).startTime||0)}));
console.log(`顾客端: 加载 ${ms}ms ｜ FCP ${cust.fcp}ms ｜ 节点 ${cust.nodes} ｜ err ${e1.length}`);
// 商家端（验证 Float 组件 lazy 后正常）
const p2=await (await (await b.newContext({viewport:{width:1600,height:1000}})).newPage());
const e2=[]; p2.on('pageerror',e=>e2.push(String(e).slice(0,110)));
await p2.goto('https://urbradar.com/',{waitUntil:'load',timeout:90000});
await p2.evaluate((s)=>localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)),S);
await p2.goto('https://urbradar.com/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p2.waitForTimeout(10000);
const mer=await p2.evaluate(()=>({
  nodes:document.querySelectorAll('#root *').length,
  有沽清:/沽清/.test(document.body.innerText||''),
  有浮窗btn:!![...document.querySelectorAll('button')].find(b=>/出票链路/.test(b.getAttribute('title')||'')),
}));
console.log('商家端:', JSON.stringify(mer), '｜ err', e2.length);
await b.close();
