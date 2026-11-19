import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1500,height:950}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.addInitScript(s=>{if(!localStorage.getItem('obsidian_merchant_auth'))localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));
  localStorage.removeItem('obsidian_loss_records');localStorage.removeItem('obsidian_processing_loss_records');},S);

// 损耗监控
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=loss',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
const loss=await p.evaluate(()=>({persisted:!!localStorage.getItem('obsidian_loss_records'), n:JSON.parse(localStorage.getItem('obsidian_loss_records')||'[]').length}));
console.log('① 损耗监控持久层:', JSON.stringify(loss));
const p2=await ctx.newPage();
await p2.setViewportSize({width:1500,height:950});
await p2.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=loss',{waitUntil:'load',timeout:90000});
await p2.waitForTimeout(8000);
const loss2=await p2.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_loss_records')||'[]').length);
console.log('② 二次访问损耗记录数:', loss2, loss2===loss.n?'(保持 ✓)':'(变化)');

// 出肉核算
const p3=await ctx.newPage();
await p3.setViewportSize({width:1500,height:950});
await p3.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=processing_loss',{waitUntil:'load',timeout:90000});
await p3.waitForTimeout(8000);
const pr=await p3.evaluate(()=>({persisted:!!localStorage.getItem('obsidian_processing_loss_records'), n:JSON.parse(localStorage.getItem('obsidian_processing_loss_records')||'[]').length}));
console.log('③ 出肉核算持久层:', JSON.stringify(pr));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await b.close();
