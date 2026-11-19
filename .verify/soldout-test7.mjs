import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const SESSION={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'测试店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const URL='http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1500,height:950}});
const p=await ctx.newPage();
await p.addInitScript(s=>{if(!localStorage.getItem('obsidian_merchant_auth'))localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},SESSION);
await p.goto(URL,{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
console.log('首访页面含沽清:', await p.evaluate(()=>(document.body.innerText.match(/已沽清/g)||[]).length));
await p.locator('[title="一键全沽清"]').first().click({force:true});
await p.waitForTimeout(3000);
console.log('点击后 已沽清:', await p.evaluate(()=>(document.body.innerText.match(/已沽清/g)||[]).length));
const p2=await ctx.newPage();
await p2.goto(URL,{waitUntil:'load',timeout:90000});
await p2.waitForTimeout(9000);
const r2=await p2.evaluate(()=>{
  const txt=document.body.innerText;
  return {
    已沽清:(txt.match(/已沽清/g)||[]).length,
    在售:(txt.match(/在售/g)||[]).length,
    lsFalse:Object.values(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).filter(v=>v===false).length,
    dishesUnavail:(()=>{const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');return d.filter(x=>x.available===false).length+'/'+d.length;})(),
    表格行:document.querySelectorAll('tbody tr').length,
    前几行:txt.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,10),
  };
});
console.log('二次访问 →', JSON.stringify(r2).slice(0,600));
await p2.screenshot({path:'.verify/second-visit.png'});
await b.close();
