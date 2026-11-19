import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const URL='http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:1500,height:950}})).newPage();
await p.addInitScript(s=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));
  localStorage.removeItem('obsidian_dish_availability_overrides');
  localStorage.removeItem('obsidian_dish_channel_overrides');},S);
await p.goto(URL,{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
const total=await p.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').length);
const selInfo=await p.evaluate(()=>[...document.querySelectorAll('select')].map(s=>({name:s.name||s.id||'?', opts:[...s.options].map(o=>o.text.trim()).slice(0,8)})));
console.log('菜品总数:', total);
console.log('下拉框:', JSON.stringify(selInfo).slice(0,400));
// 找分类下拉（选项里含中文分类名）
const idx=selInfo.findIndex(s=>s.opts.some(o=>/热销|串串|烧鸟|焗物|西餐|主食|饮品|甜品|小食/.test(o)));
console.log('分类下拉索引:', idx);
if (idx>=0){
  const sels=p.locator('select');
  const opt=await sels.nth(idx).evaluate((el)=>{const o=[...el.options].find(x=>x.value && !/all/i.test(x.value));return o?o.value:null;});
  console.log('将选择分类 value:', opt);
  if(opt) await sels.nth(idx).selectOption(opt);
  await p.waitForTimeout(2500);
  const rows=await p.evaluate(()=>document.querySelectorAll('tbody tr').length);
  console.log('筛选后表格行数:', rows);
  await p.locator('[title="一键全沽清"]').first().click({force:true});
  await p.waitForTimeout(3000);
  const r=await p.evaluate(()=>{
    const a=JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}');
    return {falseN:Object.values(a).filter(v=>v===false).length, keys:Object.keys(a).length};
  });
  console.log('沽清后 false 数:', JSON.stringify(r));
  console.log(r.falseN < total ? `>>> 只沽清了 ${r.falseN}/${total} 条（受筛选范围限制）` : `>>> 全部 ${total} 条都沽清了`);
}
await b.close();
