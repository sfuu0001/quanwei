import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:1500,height:950}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.addInitScript(s=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));
  localStorage.removeItem('obsidian_dish_availability_overrides');localStorage.removeItem('obsidian_dish_channel_overrides');},S);
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
const total=await p.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').length);
// 故意加状态筛选，验证是否仍作用于全部
const sels=p.locator('select');
const n=await sels.count();
for(let i=0;i<n;i++){
  const opts=await sels.nth(i).evaluate(el=>[...el.options].map(o=>o.text));
  if(opts.some(t=>/全渠道在售/.test(t))){ await sels.nth(i).selectOption({index:1}); console.log('已加筛选: 全渠道在售'); break; }
}
await p.waitForTimeout(2500);
await p.locator('[title="一键全沽清"]').first().click({force:true});
await p.waitForTimeout(3500);
const r=await p.evaluate(()=>{
  const a=JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}');
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  return {falseN:Object.values(a).filter(v=>v===false).length, unavail:d.filter(x=>x.available===false).length};
});
console.log('筛选状态下点全沽清 →', JSON.stringify(r), '/ 总数', total);
console.log(r.falseN===total?'>>> 通过：全部沽清':'>>> 仍只沽清了一部分');
console.log('pageerror:', errs.length);
await b.close();
