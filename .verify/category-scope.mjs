import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:1500,height:950}})).newPage();
await p.addInitScript(s=>{if(!localStorage.getItem('obsidian_merchant_auth'))localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},S);
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
// 清掉历史覆盖，从干净状态开始
await p.evaluate(()=>{localStorage.removeItem('obsidian_dish_availability_overrides');localStorage.removeItem('obsidian_dish_channel_overrides');});
await p.reload({waitUntil:'load'}); await p.waitForTimeout(8000);

const total=await p.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').length);
console.log('菜品总数:', total);

// 点第一个分类
const cats=await p.evaluate(()=>[...document.querySelectorAll('button,a,li')].map(e=>(e.innerText||'').trim()).filter(t=>/^#0\d/.test(t)).slice(0,3));
console.log('分类项样例:', JSON.stringify(cats));
const firstCat = p.locator('text=/^#01/').first();
if (await firstCat.count()) { await firstCat.click({force:true}); await p.waitForTimeout(2500); }

const shown=await p.evaluate(()=>({表格行:document.querySelectorAll('tbody tr').length, 文本含: (document.body.innerText.match(/ITEMS|条/g)||[]).length}));
console.log('选中分类后列表:', JSON.stringify(shown));

await p.locator('[title="一键全沽清"]').first().click({force:true});
await p.waitForTimeout(3000);
const r=await p.evaluate(()=>{
  const a=JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}');
  const falseN=Object.values(a).filter(v=>v===false).length;
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  return {overrideKeys:Object.keys(a).length, falseN, dishesUnavail:d.filter(x=>x.available===false).length, dishesTotal:d.length};
});
console.log('点「一键全沽清」后:', JSON.stringify(r));
console.log(r.falseN < total ? `>>> 结论：只沽清了 ${r.falseN} 条，不是全部 ${total} 条` : `>>> 结论：全部 ${total} 条都沽清了`);
await b.close();
