import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const dishes=JSON.parse(fs.readFileSync('.verify/cloud-as-dishes2.json','utf8'));
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const ctx=await b.newContext({viewport:{width:1600,height:1000}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));

await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.evaluate(({d,s})=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));
  localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d));
  localStorage.removeItem('obsidian_dish_categories');},{d:dishes,s:S});

// —— 商家端 ——
await p.goto('http://127.0.0.1:4174/index.html?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
const r1=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  return {面食可见:/面食/.test(t), 蒸炖可见:/蒸炖/.test(t), 焗煲可见:/焗煲/.test(t),
          管理按钮:!!([...document.querySelectorAll('button')].find(b=>/管理品类/.test(b.innerText||'')))};
});
console.log('① 商家端品类条:', JSON.stringify(r1));

// 打开管理弹窗
const btn=p.locator('button').filter({hasText:/管理品类/}).first();
if(await btn.count()){ await btn.click({force:true}); await p.waitForTimeout(2500); }
const r2=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const rows=[...document.querySelectorAll('div')].filter(d=>/^(面食|蒸炖|焗煲|炭烤|日式|芝士|精致|主食|风味|手作|特调)/.test((d.innerText||'').trim())).length;
  return {弹窗标题:/品类管理/.test(t), 共几个:/共 \d+ 个品类/.exec(t)?.[0]||null, 有新增框:!!document.querySelector('input[placeholder*="新品类"]'), 内置标记:(t.match(/内置/g)||[]).length};
});
console.log('② 管理弹窗:', JSON.stringify(r2));
await p.screenshot({path:'.verify/cat-manager.png'});

// 新增一个测试品类
const inp=p.locator('input[placeholder*="新品类"]').first();
if(await inp.count()){
  await inp.fill('卤味');
  await p.locator('button').filter({hasText:/新增品类/}).first().click({force:true});
  await p.waitForTimeout(2000);
  const r3=await p.evaluate(()=>{
    const ls=JSON.parse(localStorage.getItem('obsidian_dish_categories')||'[]');
    return {已存自定义:ls.map(c=>c.name), 弹窗仍有卤味:/卤味/.test(document.body.innerText||'')};
  });
  console.log('③ 新增「卤味」:', JSON.stringify(r3));
  // 关闭弹窗，看品类条是否出现
  await p.keyboard.press('Escape');
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^$/.test(x.innerText||'')&&x.querySelector('svg'));});
  const close=p.locator('div[class*="fixed inset-0"]').first();
  await p.mouse.click(30,30);
  await p.waitForTimeout(1800);
  const r4=await p.evaluate(()=>/卤味/.test(document.body.innerText||''));
  console.log('④ 品类条已含「卤味」:', r4);
  // 清掉测试品类，避免污染
  await p.evaluate(()=>localStorage.removeItem('obsidian_dish_categories'));
}
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await b.close();
