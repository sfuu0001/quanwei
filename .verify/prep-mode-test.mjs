import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const dishes = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const ctx=await b.newContext({viewport:{width:1600,height:1000}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.evaluate(({d,s})=>{ localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)); localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d)); },{d:dishes,s:S});
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(10000);

// 打开第一条菜品的编辑弹窗
const opened = await p.evaluate(()=>{
  const btns=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='编辑');
  if(btns.length){ btns[0].click(); return '编辑按钮 x'+btns.length; }
  return null;
});
console.log('打开编辑入口:', opened);
await p.waitForTimeout(3000);
const modal = await p.evaluate(()=>{
  const t=document.body.innerText||'';
  return {有弹窗:/出餐方式/.test(t), 有新鲜现制:/新鲜现制/.test(t), 有快速预制:/快速预制/.test(t), 有SOP:/SOP 工艺/.test(t)};
});
console.log('弹窗检查:', JSON.stringify(modal));
await p.screenshot({path:'.verify/prep-mode.png'});
if (modal.有快速预制) {
  // 点「快速预制」
  await p.evaluate(()=>{ const el=[...document.querySelectorAll('button')].find(x=>(x.innerText||'').includes('快速预制')); el&&el.click(); });
  await p.waitForTimeout(800);
  // 保存
  const saved = await p.evaluate(()=>{ const el=[...document.querySelectorAll('button')].find(x=>/保存|确认应用|应用修改/.test(x.innerText||'')); if(el){el.click();return el.innerText.trim();} return null; });
  await p.waitForTimeout(2500);
  console.log('保存按钮:', saved);
  const after = await p.evaluate(()=>{
    const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
    const hit=d.filter(x=>x.preparationMode);
    return {写入条数:hit.length, 样例:hit.slice(0,2).map(x=>({name:x.name,mode:x.preparationMode}))};
  });
  console.log('落库:', JSON.stringify(after));
}
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await b.close();
