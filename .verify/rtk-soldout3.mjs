import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.addInitScript(s=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));
  localStorage.removeItem('obsidian_dish_availability_overrides');
  localStorage.removeItem('obsidian_dish_channel_overrides');},S);
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=orders',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
// 用坐标点底部「应急」
const box = await p.evaluate(()=>{
  const els=[...document.querySelectorAll('*')].filter(e=>(e.textContent||'').trim()==='应急' && e.children.length<=2);
  const e=els[els.length-1]; if(!e) return null;
  const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};
});
console.log('应急 tab 坐标:', JSON.stringify(box));
if(box){ await p.mouse.click(box.x,box.y); }
await p.waitForTimeout(4000);
const txt=await p.evaluate(()=>document.body.innerText);
console.log('含"档口沽清":', /档口沽清/.test(txt));
const items=await p.evaluate(()=>{
  const t=document.body.innerText;
  const i=t.indexOf('档口沽清');
  return i>=0? t.slice(i,i+260).replace(/\n+/g,' | ') : '(未找到)';
});
console.log('片段:', items);
await p.screenshot({path:'.verify/rtk-alerts2.png'});
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await b.close();
