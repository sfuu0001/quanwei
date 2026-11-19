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

const addBtn=p.locator('article button[class*="121212"]').first();
if(await addBtn.count()){
  await addBtn.click({force:true}); await p.waitForTimeout(1200);
  await addBtn.click({force:true}); await p.waitForTimeout(1800);
}

// 不跳转，直接读当前页面（底部结算条应出现）
const now=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const arr=[...t.matchAll(/¥\s*([\d,]+\.?\d{0,2})/g)].map(m=>parseFloat(String(m[1]).replace(/,/g,'')));
  return {uniq:[...new Set(arr)].slice(0,12), hasCartBar:/结算|去结算|合计|已选/.test(t)};
});
console.log('加购 2 份后页面金额:', JSON.stringify(now));

// 再点底部购物车入口（同页内导航，state 不丢）
const cartEntry=p.locator('button').filter({hasText:/购物车|结算|去结算/}).last();
if(await cartEntry.count()){ await cartEntry.click({force:true}); await p.waitForTimeout(3000); }
const cartPage=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const arr=[...t.matchAll(/¥\s*([\d,]+\.?\d{0,2})/g)].map(m=>parseFloat(String(m[1]).replace(/,/g,'')));
  return {uniq:[...new Set(arr)].slice(0,12), head:t.slice(0,120).replace(/\n/g,' ')};
});
console.log('购物车页金额:', JSON.stringify(cartPage).slice(0,300));
console.log('断言: 2 份应为', (dish.price*2).toFixed(2), '｜4 倍错误为', (dish.price*4).toFixed(2));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/amount-check.png'});
await b.close();
