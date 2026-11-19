import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1440,height:950}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.goto('http://127.0.0.1:4174/?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(6000);

// 前置状态
const before = await p.evaluate(()=>{
  const k='obsidian_dish_availability_overrides';
  const raw = localStorage.getItem(k);
  const flat = localStorage.getItem('obsidian_truck_dishes');
  let avail=[];
  try { avail = JSON.parse(flat||'[]').map(d=>({id:d.id,available:d.available})); } catch(e){}
  return {
    overrideKey: raw ? Object.keys(JSON.parse(raw)).length : null,
    overrideFalseCount: raw ? Object.values(JSON.parse(raw)).filter(v=>v===false).length : null,
    dishTotal: avail.length,
    dishUnavailable: avail.filter(d=>d.available===false).length,
  };
});
console.log('=== 点击前 ===', JSON.stringify(before));

// 找 一键全沽清 按钮
const btn = p.locator('[title="一键全沽清"]');
const cnt = await btn.count();
console.log('一键全沽清 按钮数量:', cnt);
if (cnt === 0) {
  const titles = await p.evaluate(()=>[...document.querySelectorAll('[title]')].map(e=>e.getAttribute('title')).slice(0,40));
  console.log('页面上存在的 title:', JSON.stringify(titles));
} else {
  await btn.first().click({force:true});
  await p.waitForTimeout(2500);
  const toast = await p.evaluate(()=>{
    const t=[...document.querySelectorAll('[class*="toast"],[role="status"],[class*="Toast"]')].map(e=>e.textContent||'').join(' | ');
    return t.slice(0,200);
  });
  console.log('Toast:', toast);
  const after = await p.evaluate(()=>{
    const k='obsidian_dish_availability_overrides';
    const raw = localStorage.getItem(k);
    const flat = localStorage.getItem('obsidian_truck_dishes');
    let avail=[];
    try { avail = JSON.parse(flat||'[]').map(d=>({id:d.id,available:d.available})); } catch(e){}
    return {
      overrideKey: raw ? Object.keys(JSON.parse(raw)).length : null,
      overrideFalseCount: raw ? Object.values(JSON.parse(raw)).filter(v=>v===false).length : null,
      dishUnavailable: avail.filter(d=>d.available===false).length,
      soldOutText: (document.body.innerText.match(/已沽清/g)||[]).length,
    };
  });
  console.log('=== 点击后 ===', JSON.stringify(after));
}
console.log('pageerror:', errs.length); errs.slice(0,3).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/soldout-after.png', fullPage:false});
await b.close();
