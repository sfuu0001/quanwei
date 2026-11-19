import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const SESSION={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'测试店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.addInitScript(s=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},SESSION);
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
const r=await p.evaluate(()=>{
  const txt=document.body.innerText;
  return {
    菜品行数:document.querySelectorAll('article').length,
    已售罄文本:(txt.match(/已售罄|售罄|沽清|补货中/g)||[]).length,
    lsFalse:Object.values(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).filter(v=>v===false).length,
    dishesUnavail:(()=>{const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');return d.filter(x=>x.available===false).length+'/'+d.length;})(),
    前几行:txt.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,12),
  };
});
console.log(JSON.stringify(r,null,1).slice(0,900));
await p.screenshot({path:'.verify/customer-after-soldout.png'});
await b.close();
