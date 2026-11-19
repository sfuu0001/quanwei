import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const SESSION={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'测试店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1500,height:950}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.addInitScript(s=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},SESSION);
await p.goto('http://127.0.0.1:4174/?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);

// 1) 一键全沽清
await p.locator('[title="一键全沽清"]').first().click({force:true});
await p.waitForTimeout(3000);
const afterClick = await p.evaluate(()=>({
  soldOut:(document.body.innerText.match(/已沽清/g)||[]).length,
  lsFalse:Object.values(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).filter(v=>v===false).length,
}));
console.log('① 点击后 →', JSON.stringify(afterClick));

// 2) 刷新看是否保持
await p.reload({waitUntil:'load'});
await p.waitForTimeout(8000);
const afterReload = await p.evaluate(()=>({
  soldOut:(document.body.innerText.match(/已沽清/g)||[]).length,
  lsFalse:Object.values(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).filter(v=>v===false).length,
  dishesUnavail:(()=>{const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');return d.filter(x=>x.available===false).length;})(),
}));
console.log('② 刷新后 →', JSON.stringify(afterReload));

// 3) 顾客端看是否也沽清
const pc = await ctx.newPage();
await pc.goto('http://127.0.0.1:4174/',{waitUntil:'load',timeout:90000});
await pc.waitForTimeout(6000);
const cust = await pc.evaluate(()=>({
  soldOutText:(document.body.innerText.match(/已售罄|沽清|售完/g)||[]).length,
  dishRows: document.querySelectorAll('article').length,
}));
console.log('③ 顾客端 →', JSON.stringify(cust));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await b.close();
