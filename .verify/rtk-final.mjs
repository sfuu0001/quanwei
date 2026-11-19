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

const before=await p.evaluate(()=>{
  const a=JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}');
  return {keys:Object.keys(a).length, falseN:Object.values(a).filter(v=>v===false).length};
});
console.log('点击前 localStorage:', JSON.stringify(before));

const clicked = await p.evaluate(()=>{
  const btns=[...document.querySelectorAll('button')].filter(btn=>{
    const t=(btn.textContent||'');
    return t.includes('沽清') && btn.querySelector('.material-symbols-outlined');
  });
  if(!btns.length) return {ok:false, reason:'未找到矩阵沽清按钮',样本:[...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim().slice(0,12)).slice(0,20)};
  btns[0].click();
  return {ok:true, count:btns.length, text:(btns[0].textContent||'').trim().slice(0,20)};
});
console.log('点击结果:', JSON.stringify(clicked).slice(0,300));
await p.waitForTimeout(2500);

const after=await p.evaluate(()=>{
  const a=JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}');
  const c=JSON.parse(localStorage.getItem('obsidian_dish_channel_overrides')||'{}');
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  return {availKeys:Object.keys(a).length, falseN:Object.values(a).filter(v=>v===false).length,
          chKeys:Object.keys(c).length, dishesUnavail:d.filter(x=>x.available===false).length+'/'+d.length,
          toast:(document.body.innerText.match(/已全渠道沽清[^\n]*|已恢复供应[^\n]*|未开放[^\n]*/)||['(无)'])[0]};
});
console.log('点击后:', JSON.stringify(after));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/rtk-final.png'});
await b.close();
