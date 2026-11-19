import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const dishes = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes', JSON.stringify(d)); localStorage.removeItem('obsidian_dish_categories'); }, dishes);
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
const r = await p.evaluate(()=>{
  const t=document.body.innerText||'';
  return {含面食:t.includes('面食'), 含蒸炖:t.includes('蒸炖'), 含焗煲:t.includes('焗煲'),
          侧栏文本:t.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,16)};
});
console.log('顾客端分类栏:', JSON.stringify(r,null,1).slice(0,700));
console.log('pageerror:', errs.length);
await p.screenshot({path:'.verify/customer-cats.png'});
await b.close();
