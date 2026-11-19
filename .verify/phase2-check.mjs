import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const req=[]; const errs=[];
p.on('request',r=>{const u=r.url(); if(/\.js(\?|$)/.test(u)) req.push(u.split('/').pop());});
p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.goto('http://127.0.0.1:4174/',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(4000);
const r=await p.evaluate(()=>{
  const f=n=>{const e=performance.getEntriesByType('paint').find(x=>x.name===n);return e?Math.round(e.startTime):null};
  return {fcp:f('first-contentful-paint'), kids:document.querySelectorAll('#root *').length,
    dishes:document.querySelectorAll('#root img').length,
    navText:[...document.querySelectorAll('#root nav, #root [class*="tab"]')].map(e=>e.textContent||'').join(' ').slice(0,80)};
});
console.log('FCP:', r.fcp+'ms ｜ #root 节点:', r.kids, '｜ 图片数:', r.dishes);
console.log('pageerror:', errs.length); errs.slice(0,3).forEach(e=>console.log('   '+e));
console.log('动态 chunk 是否加载:');
const dyn = req.filter(n=>/versionPointer|merchantAutoPrint|autoPrint|escpos/i.test(n));
console.log('  ', dyn.length? dyn.join(', ') : '（未在 4s 内出现，可能命名已压缩）');
console.log('总 JS 请求数:', req.length);
await b.close();
