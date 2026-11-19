import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.addInitScript(s=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));
  localStorage.removeItem('obsidian_dish_availability_overrides');
  localStorage.removeItem('obsidian_dish_channel_overrides');},S);
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=orders',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
await p.mouse.click(297.8, 915);
await p.waitForTimeout(4000);

// 真实菜品名对照
const realNames = await p.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').map(d=>d.name).slice(0,5));
console.log('宿主真实前 5 个菜名:', JSON.stringify(realNames));
const matrixNames = await p.evaluate(()=>{
  const t=document.body.innerText;
  return realNamesPlaceholder=null;
}).catch(()=>null);
const shown = await p.evaluate((names)=>{
  const t=document.body.innerText;
  return names.map(n=>({n, 出现:t.includes(n)}));
}, realNames);
console.log('矩阵里能否看到这些真实菜名:', JSON.stringify(shown));
console.log('是否还残留演示名「果木烟熏黑豚炙烤五花」:', await p.evaluate(()=>document.body.innerText.includes('果木烟熏黑豚炙烤五花')));

// 点第一个沽清按钮
const before = await p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}')).length);
const btn = p.locator('button').filter({hasText:/^沽清$/}).first();
const cnt = await btn.count();
console.log('「沽清」按钮数:', cnt);
if (cnt) {
  await btn.click({force:true});
  await p.waitForTimeout(2500);
  const after = await p.evaluate(()=>{
    const a=JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}');
    const c=JSON.parse(localStorage.getItem('obsidian_dish_channel_overrides')||'{}');
    return {availKeys:Object.keys(a).length, falseN:Object.values(a).filter(v=>v===false).length, chKeys:Object.keys(c).length};
  });
  console.log('点击前 override 键数:', before, '→ 点击后:', JSON.stringify(after));
  const toast = await p.evaluate(()=>(document.body.innerText.match(/已全渠道沽清[^\n]*|已恢复供应[^\n]*|未开放[^\n]*/)||['(无 toast)'])[0]);
  console.log('Toast:', toast);
}
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/rtk-fixed.png'});
await b.close();
