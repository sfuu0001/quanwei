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

// 点菜品行打开详情
await p.locator('article').first().click({force:true});
await p.waitForTimeout(2500);
const modalOpen=await p.evaluate(()=>/加入购物车|立即购买|规格|数量/.test(document.body.innerText||''));
console.log('详情弹窗打开:', modalOpen);

// 数量 +1
const plus=p.locator('button').filter({hasText:/^\+$/}).first();
if(await plus.count()){ await plus.click({force:true}); await p.waitForTimeout(800); }
// 加购
const addToCart=p.locator('button').filter({hasText:/加入购物车|加入清单/}).first();
if(await addToCart.count()){ await addToCart.click({force:true}); await p.waitForTimeout(2500); console.log('已点加入购物车'); }

// 关弹窗，看底部结算条金额
await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
const r=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const arr=[...t.matchAll(/¥\s*([\d,]+\.?\d{0,2})/g)].map(m=>parseFloat(String(m[1]).replace(/,/g,'')));
  const nums=[...new Set(arr)];
  return {amounts:nums.slice(0,15), has126:nums.includes(126), has252:nums.includes(252), tail:t.slice(-200).replace(/\n/g,' ')};
});
console.log('结果:', JSON.stringify(r).slice(0,420));
console.log('断言: 2 份='+ (dish.price*2).toFixed(0) +' | 4 倍错误='+ (dish.price*4).toFixed(0));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/amount-check2.png'});
await b.close();
