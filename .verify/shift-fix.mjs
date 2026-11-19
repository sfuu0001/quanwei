import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1500,height:950}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.addInitScript(s=>{if(!localStorage.getItem('obsidian_merchant_auth'))localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));
  localStorage.removeItem('obsidian_shift_records');localStorage.removeItem('obsidian_shift_reservations');},S);
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=shifts',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
// 持久层是否已初始化
const init=await p.evaluate(()=>({
  records: localStorage.getItem('obsidian_shift_records')?.length||0,
  reservations: localStorage.getItem('obsidian_shift_reservations')?.length||0,
}));
console.log('① 持久层初始化:', JSON.stringify(init));

// 切到预订子页并新增一条预订
const sub = p.locator('button').filter({hasText:/预订|预约/}).last();
if (await sub.count()) { await sub.click({force:true}); await p.waitForTimeout(1500); }
const resBefore = await p.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_shift_reservations')||'[]').length);
// 找提交按钮（新增预订表单）
const submitBtns = await p.evaluate(()=>[...document.querySelectorAll('button')].map(b=>(b.innerText||'').trim()).filter(t=>/添加预订|创建预订|预订$|确认/.test(t)).slice(0,6));
console.log('② 预订前条数:', resBefore, '｜相关按钮:', JSON.stringify(submitBtns));
const btn = p.locator('button').filter({hasText:/添加预订|创建预订|确认/}).last();
if (await btn.count()) { await btn.click({force:true}); await p.waitForTimeout(2000); }
const resAfter = await p.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_shift_reservations')||'[]').length);
console.log('③ 提交后条数:', resAfter, resAfter>resBefore?'(新增成功)':'(未新增)');

// 二次访问验证
const p2=await ctx.newPage();
await p2.setViewportSize({width:1500,height:950});
await p2.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=shifts',{waitUntil:'load',timeout:90000});
await p2.waitForTimeout(8000);
const persist=await p2.evaluate(()=>({
  reservations: JSON.parse(localStorage.getItem('obsidian_shift_reservations')||'[]').length,
  records: JSON.parse(localStorage.getItem('obsidian_shift_records')||'[]').length,
}));
console.log('④ 二次访问:', JSON.stringify(persist), persist.reservations===resAfter?'(保持 ✓)':'(丢失 ✗)');
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/shift-fix.png'});
await b.close();
