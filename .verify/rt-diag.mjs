import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const all = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
const one = [{...all.find(d=>d.id==='dish-1'), available:true}];
const BASE='http://urbradar.com';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 8.218.78.55']});

// A：顾客，注入 WS 探针
const ctxA=await b.newContext({viewport:{width:430,height:932}});
const pA=await ctxA.newPage();
await pA.addInitScript(()=>{
  window.__wslog=[];
  const Orig=window.WebSocket;
  window.WebSocket=function(url,proto){
    const ws=new Orig(url,proto);
    window.__wsinfo={url:String(url)};
    ws.addEventListener('open',()=>window.__wslog.push({t:'open',url:String(url),at:Date.now()}));
    ws.addEventListener('message',(e)=>window.__wslog.push({t:'msg',data:String(e.data).slice(0,200),at:Date.now()}));
    ws.addEventListener('error',()=>window.__wslog.push({t:'error',url:String(url),at:Date.now()}));
    ws.addEventListener('close',(e)=>window.__wslog.push({t:'close',code:e.code,at:Date.now()}));
    return ws;
  };
  window.WebSocket.prototype=Orig.prototype;
});
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_channel_overrides'); localStorage.removeItem('obsidian_dish_availability_overrides'); },one);
await pA.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pA.waitForTimeout(9000);
console.log('A WS 连接信息:', JSON.stringify(await pA.evaluate(()=>window.__wsinfo||null)));
console.log('A WS 日志(前3条):', JSON.stringify((await pA.evaluate(()=>window.__wslog||[])).slice(0,3)));

// B：商家
const ctxB=await b.newContext({viewport:{width:1600,height:1000}});
const pB=await ctxB.newPage();
await pB.goto(`${BASE}/index.html`,{waitUntil:'load',timeout:90000});
await pB.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); localStorage.removeItem('obsidian_dish_channel_overrides'); },{d:one,s:S});
await pB.goto(`${BASE}/index.html?role=merchant&merchantTab=menu`,{waitUntil:'load',timeout:90000});
await pB.waitForTimeout(12000);

const beforeB = await pB.evaluate(()=>({ch:localStorage.getItem('obsidian_dish_channel_overrides'), av:localStorage.getItem('obsidian_dish_availability_overrides')}));
await pB.evaluate(()=>{ const x=[...document.querySelectorAll('button')].filter(y=>/^堂食/.test((y.innerText||'').trim())); x[0]&&x[0].click(); });
await pB.waitForTimeout(2500);
const afterB = await pB.evaluate(()=>({ch:(localStorage.getItem('obsidian_dish_channel_overrides')||'').slice(0,120), av:(localStorage.getItem('obsidian_dish_availability_overrides')||'').slice(0,80)}));
console.log('B 点击前:', JSON.stringify(beforeB).slice(0,140));
console.log('B 点击后:', JSON.stringify(afterB).slice(0,200));

await pA.waitForTimeout(1500);
console.log('A WS 日志(全部):', JSON.stringify(await pA.evaluate(()=>window.__wslog||[])).slice(0,600));
console.log('A channel 覆盖层:', await pA.evaluate(()=>localStorage.getItem('obsidian_dish_channel_overrides')));
await b.close();
