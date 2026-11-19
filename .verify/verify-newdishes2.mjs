import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const NAMES=['快炒黄牛肉','干煸藕丝','皮蛋豆腐','肉丝拌川','椒盐虾','椒盐大虾','红萝卜炖牛腩','排骨玉米','黑鸭煲','清炒虾','蒜椒炒上脑','铁板鱿鱼','辣皮子炖牛排','辣皮子牛排骨'];
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6',]});
const ctx=await b.newContext({viewport:{width:1600,height:1000}});
await ctx.addInitScript(s=>{if(!localStorage.getItem('obsidian_merchant_auth'))localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},S);
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto('https://urbradar.com/index.html?role=merchant&merchantTab=menu',{waitUntil:'commit',timeout:90000});
await p.waitForTimeout(30000);  // 等云拉取完成
const r = await p.evaluate((names)=>{
  const t=document.body.innerText||'';
  const ls = JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  return {
    本地菜品总数: ls.length,
    页面可见新菜: names.filter(n=>t.includes(n)).length,
    存储中新菜: names.filter(n=>ls.some(d=>d.name===n)).length,
    缺失: names.filter(n=>!t.includes(n)),
  };
}, NAMES);
console.log('商家端·菜品沽清:', JSON.stringify(r,null,1).slice(0,500));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/merchant-newdishes.png'});
await b.close();
