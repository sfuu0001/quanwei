import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const SESSION={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'测试店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1500,height:950}});
await ctx.addInitScript(s=>{if(!localStorage.getItem('obsidian_merchant_auth'))localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},SESSION);

const mp=await ctx.newPage();
await mp.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await mp.waitForTimeout(8000);
await mp.locator('[title="一键全沽清"]').first().click({force:true});
await mp.waitForTimeout(3000);
const mState=await mp.evaluate(()=>({
  lsFalse:Object.values(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).filter(v=>v===false).length,
  dishesUnavail:(()=>{const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');return d.filter(x=>x.available===false).length+'/'+d.length;})(),
  已沽清:(document.body.innerText.match(/已沽清/g)||[]).length,
}));
console.log('商家端（点击后）:', JSON.stringify(mState));

// 同一 context 里开顾客端
const cp=await ctx.newPage();
await cp.setViewportSize({width:430,height:932});
await cp.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await cp.waitForTimeout(9000);
const cState=await cp.evaluate(()=>{
  const txt=document.body.innerText;
  const arts=[...document.querySelectorAll('article')];
  return {
    lsFalse:Object.values(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).filter(v=>v===false).length,
    菜品行数:arts.length,
    售罄字样:(txt.match(/已售罄|售罄|沽清|补货中|已下架/g)||[]).length,
    前两行文本:arts.slice(0,2).map(a=>a.innerText.replace(/\n/g,' | ').slice(0,90)),
  };
});
console.log('顾客端（同上下文）:', JSON.stringify(cState,null,1).slice(0,700));
await cp.screenshot({path:'.verify/customer-crossrole.png'});
await b.close();
