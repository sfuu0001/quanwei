import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(6000);

const dish=await p.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  const x=d.find(i=>i.available!==false)||d[0];
  return {name:x.name,price:x.price};
});
console.log('测试菜品:', dish.name, 'CNY', dish.price);

const sel='article button[class*="121212"]';
const cnt=await p.locator(sel).count();
console.log('加购按钮数:', cnt);
if(cnt>0){
  const addBtn=p.locator(sel).first();
  await addBtn.click({force:true}); await p.waitForTimeout(1200);
  await addBtn.click({force:true}); await p.waitForTimeout(1500);
}

await p.goto('http://127.0.0.1:4174/index.html?tab=cart',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(7000);
const res=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const arr=[...t.matchAll(/¥\s*([\d,]+\.\d{2})/g)].map(m=>parseFloat(String(m[1]).replace(/,/g,'')));
  const uniq=[...new Set(arr)];
  return {prices: uniq.slice(0,10), head: t.slice(0,160).replace(/\n/g,' ')};
});
console.log('页面金额:', JSON.stringify(res).slice(0,320));
console.log('预期(2份):', (dish.price*2).toFixed(2), '| 错误(4倍):', (dish.price*4).toFixed(2));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/amount-check.png'});
await b.close();
