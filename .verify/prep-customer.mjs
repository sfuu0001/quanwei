import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const dishes = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
// 造两个样本：一个开放自选、一个不开放
dishes.forEach(d=>{ if(d.id==='dish-1'){ d.preparationMode='quick_prefab'; d.preparationSelectable=true; } if(d.id==='dish-2'){ d.preparationMode='fresh_made'; d.preparationSelectable=false; } });
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});

// ---- 商家端：开关 + 保存 ----
const ctxM=await b.newContext({viewport:{width:1600,height:1000}});
const pM=await ctxM.newPage(); const errM=[]; pM.on('pageerror',e=>errM.push(String(e).slice(0,140)));
await pM.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await pM.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); },{d:dishes,s:S});
await pM.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await pM.waitForTimeout(10000);
await pM.evaluate(()=>{ const x=[...document.querySelectorAll('button')].filter(y=>(y.innerText||'').trim()==='编辑'); x[0]&&x[0].click(); });
await pM.waitForTimeout(2500);
const m = await pM.evaluate(()=>{
  const t=document.body.innerText||'';
  const sw=document.querySelector('[role="switch"][aria-label="开放给顾客自选"]');
  return {有开关:!!sw, 开关状态:sw?sw.getAttribute('aria-checked'):null, 有文案:/开放给顾客自选/.test(t)};
});
console.log('【商家端】', JSON.stringify(m));
await pM.screenshot({path:'.verify/prep-merchant-switch.png'});

// ---- 顾客端：可见性 ----
const ctxC=await b.newContext({viewport:{width:430,height:932}});
const pC=await ctxC.newPage(); const errC=[]; pC.on('pageerror',e=>errC.push(String(e).slice(0,140)));
await pC.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await pC.evaluate((d)=>localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)),dishes);
await pC.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await pC.waitForTimeout(9000);
// 打开 dish-1（开放自选）详情
const openedOpen = await pC.evaluate(()=>{
  const cards=[...document.querySelectorAll('article,button,div')].filter(x=>(x.innerText||'').includes('炭烤和牛小汉堡'));
  const el=cards[cards.length-1]; if(el){el.click();return true;} return false;
});
await pC.waitForTimeout(2500);
const c1 = await pC.evaluate(()=>{
  const t=document.body.innerText||'';
  return {详情已开:/加入购物车|立即购买/.test(t), 显示出餐方式:/出餐方式/.test(t), 有新鲜现制:/新鲜现制/.test(t), 有快速预制:/快速预制/.test(t)};
});
console.log('【顾客端·开放自选菜品】', JSON.stringify(c1));
await pC.screenshot({path:'.verify/prep-customer-modal.png'});
console.log('pageerror 商家:',errM.length,'顾客:',errC.length);
await b.close();
