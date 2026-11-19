import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(6000);

// 探测 cart 存储键
const keys=await p.evaluate(()=>Object.keys(localStorage).filter(k=>/cart/i.test(k)));
console.log('cart 相关键:', JSON.stringify(keys));

// 读第一道在售菜
const dish=await p.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  const x=d.find(i=>i.available!==false);
  return x?{id:x.id,name:x.name,price:x.price}:null;
});
console.log('测试菜品:', JSON.stringify(dish));

// 点加购按钮（列表行右侧黑色方块）两次
const addBtns=p.locator('button').filter({has:p.locator('svg')});
const before=await p.evaluate(()=>document.querySelectorAll('article').length);
const cartBtn=p.locator('article').first().locator('button').last();
if(await cartBtn.count()){ await cartBtn.click({force:true}); await p.waitForTimeout(1200); await cartBtn.click({force:true}); await p.waitForTimeout(1500); }

const cart=await p.evaluate(()=>{
  const ks=Object.keys(localStorage).filter(k=>/cart/i.test(k));
  const out={};
  for(const k of ks){ try{ const v=JSON.parse(localStorage.getItem(k)); if(Array.isArray(v)&&v.length&&v[0].calculatedPrice!==undefined) out[k]=v.map(i=>({n:i.dish?.name,q:i.quantity,cp:i.calculatedPrice})); }catch(e){} }
  return out;
});
console.log('购物车数据:', JSON.stringify(cart).slice(0,400));
console.log('pageerror:', errs.length);
await b.close();
