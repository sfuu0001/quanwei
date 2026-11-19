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
// 点「应急」tab
const tab = p.locator('button,div,a').filter({hasText:/^\s*应急\s*$/}).last();
await tab.click({force:true}).catch(()=>{});
await p.waitForTimeout(3500);
const txt = await p.evaluate(()=>document.body.innerText);
console.log('含"档口沽清":', /档口沽清/.test(txt));
// 找一个沽清按钮
const btns = await p.evaluate(()=>[...document.querySelectorAll('button')].map(b=>(b.innerText||'').trim()).filter(t=>/沽清|补库|上架/.test(t)).slice(0,10));
console.log('沽清类按钮:', JSON.stringify(btns));
await p.screenshot({path:'.verify/rtk-alerts.png'});
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await b.close();
