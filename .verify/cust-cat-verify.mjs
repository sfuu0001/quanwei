import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const dishes=JSON.parse(fs.readFileSync('.verify/cloud-as-dishes2.json','utf8'));
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.evaluate((d)=>{localStorage.setItem('obsidian_truck_dishes',JSON.stringify(d));
  localStorage.removeItem('obsidian_dish_categories');},dishes);
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
const r=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  return {
    面食:/面食/.test(t), 蒸炖:/蒸炖/.test(t), 焗煲:/焗煲/.test(t),
    左侧栏项数: document.querySelectorAll('aside button, nav button').length,
    含菜品名: /肉丝拌川/.test(t)||/红萝卜炖牛腩/.test(t)||/黑鸭煲/.test(t),
  };
});
console.log('顾客端分类栏:', JSON.stringify(r));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/customer-cats.png'});
await b.close();
