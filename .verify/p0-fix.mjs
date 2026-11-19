import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1500,height:950}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.addInitScript(s=>{if(!localStorage.getItem('obsidian_merchant_auth'))localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},S);

// ===== 测试 1: GPS 状态立即落库 =====
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=gps',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
const before = await p.evaluate(()=>{
  const keys=Object.keys(localStorage).filter(k=>/truck_location|gps_draft/.test(k));
  return keys.map(k=>({k, v: (localStorage.getItem(k)||'').slice(0,120)}));
});
console.log('【GPS】点击前相关存储键:', JSON.stringify(before));
await p.locator('[title="打烊"]').first().click({force:true});
await p.waitForTimeout(2000);
const after=await p.evaluate(()=>{
  const keys=Object.keys(localStorage).filter(k=>/truck_location/.test(k));
  const found={};
  for(const k of keys){const v=localStorage.getItem(k)||''; if(v.includes('"status":"closed"')||v.includes("status: closed")) found[k]=true;}
  const anyClosed = keys.some(k=>(localStorage.getItem(k)||'').includes('closed'));
  const draft=localStorage.getItem(Object.keys(localStorage).find(k=>/gps_draft/.test(k))||'');
  return {anyClosedInConfigs:anyClosed, draftHasClosed: draft?draft.includes('closed'):null, cfgKeys:keys.length};
});
console.log('【GPS】点「打烊」后:', JSON.stringify(after));
const toast = await p.evaluate(()=>(document.body.innerText.match(/打烊[^│\n]*/)||['(无)'])[0]);
console.log('【GPS】Toast:', toast);
// 刷新验证
const p2=await ctx.newPage();
await p2.setViewportSize({width:1500,height:950});
await p2.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=gps',{waitUntil:'load',timeout:90000});
await p2.waitForTimeout(8000);
const closedActive = await p2.evaluate(()=>{
  const btn=[...document.querySelectorAll('[title="打烊"]')][0];
  return btn ? btn.className.includes('bg-slate-700') : null;
});
console.log('【GPS】刷新后「打烊」按钮是否为选中态:', closedActive);
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p2.screenshot({path:'.verify/gps-after.png'});
await b.close();
