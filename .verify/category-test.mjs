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
await p.evaluate(({d,s})=>{
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify(d));
  localStorage.removeItem('obsidian_dish_categories');
},{d:dishes,s:S});
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(10000);

// 1) 品类条是否含新品类 + 管理按钮
const bar = await p.evaluate(()=>{
  const t=document.body.innerText||'';
  return {
    含面食:t.includes('面食'), 含蒸炖:t.includes('蒸炖'), 含焗煲:t.includes('焗煲'),
    有管理按钮:!![...document.querySelectorAll('button')].find(b=>/管理品类/.test(b.innerText||'')),
  };
});
console.log('① 品类条:', JSON.stringify(bar));

// 2) 打开管理弹窗
const btn = p.locator('button').filter({hasText:/管理品类/}).first();
if (await btn.count()) {
  await btn.click({force:true});
  await p.waitForTimeout(2000);
  const modal = await p.evaluate(()=>{
    const t=document.body.innerText||'';
    return {弹窗打开:/品类管理/.test(t), 列出品类数:(t.match(/内置/g)||[]).length, 含新增框:/输入新品类名称/.test(t)};
  });
  console.log('② 管理弹窗:', JSON.stringify(modal));

  // 3) 新增一个自定义品类
  await p.locator('input[placeholder*="输入新品类名称"]').first().fill('卤味');
  await p.locator('button').filter({hasText:/新增品类/}).first().click({force:true});
  await p.waitForTimeout(2000);
  const added = await p.evaluate(()=>{
    const t=document.body.innerText||'';
    const ls=JSON.parse(localStorage.getItem('obsidian_dish_categories')||'[]');
    return {弹窗内出现卤味:t.includes('卤味'), 已落库:ls.length, 落库内容:ls.map(x=>x.name)};
  });
  console.log('③ 新增品类:', JSON.stringify(added));
  await p.screenshot({path:'.verify/category-modal.png'});
  // 关闭弹窗看品类条是否更新
  await p.keyboard.press('Escape');
  await p.locator('button').filter({hasText:/^$/}).first().click({force:true}).catch(()=>{});
  await p.waitForTimeout(1500);
  const barAfter = await p.evaluate(()=>(document.body.innerText||'').includes('卤味'));
  console.log('④ 品类条同步出现「卤味」:', barAfter);
}
console.log('pageerror:', errs.length); errs.slice(0,3).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/category-final.png'});
await b.close();
