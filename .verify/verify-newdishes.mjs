import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const NAMES=['快炒黄牛肉','干煸藕丝','皮蛋豆腐','肉丝拌川','椒盐虾','椒盐大虾','红萝卜炖牛腩','排骨玉米','黑鸭煲','清炒虾','蒜椒炒上脑','铁板鱿鱼','辣皮子炖牛排','辣皮子牛排骨'];
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const ctx=await b.newContext({viewport:{width:1600,height:1000}});
await ctx.addInitScript(s=>{if(!localStorage.getItem('obsidian_merchant_auth'))localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},S);
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto('http://urbradar.com/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:120000});
await p.waitForTimeout(12000);
const r = await p.evaluate((names)=>{
  const t=document.body.innerText||'';
  const ls = JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  const found = names.filter(n=>t.includes(n));
  const inStore = names.filter(n=>ls.some(d=>d.name===n));
  return {页面可见:found.length, 存储中:inStore.length, 本地菜品总数:ls.length, 缺失:names.filter(n=>!t.includes(n))};
}, NAMES);
console.log('商家端·菜品沽清:', JSON.stringify(r,null,1).slice(0,420));
// 搜索命中第一道，确认能操作
const hasRow = await p.evaluate(()=>/快炒黄牛肉/.test(document.body.innerText||''));
console.log('页面含「快炒黄牛肉」:', hasRow);
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/merchant-newdishes.png'});
await b.close();
