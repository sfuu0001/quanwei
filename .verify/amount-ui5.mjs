import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(6000);

// 加购 1 份
await p.locator('article').first().click({force:true});
await p.waitForTimeout(2200);
const addBtn=p.locator('button').filter({hasText:/加入购物车|加入清单/}).first();
if(await addBtn.count()){ await addBtn.click({force:true}); await p.waitForTimeout(2200); }
await p.keyboard.press('Escape'); await p.waitForTimeout(1200);

// 读底部小计（1 份）
const s1=await p.evaluate(()=>{const m=(document.body.innerText||'').match(/小计\s*¥\s*([\d.]+)/); return m?parseFloat(m[1]):null;});
console.log('加购 1 份后小计:', s1);

// 进入购物车（点小计条）
const bar=p.locator('div,button').filter({hasText:/小计\s*¥/}).last();
if(await bar.count()){ await bar.click({force:true}); await p.waitForTimeout(3000); }
const onCart=await p.evaluate(()=>/餐车选购清单|费用明细|去结算/.test(document.body.innerText||''));
console.log('已进购物车页:', onCart);

// 找数量 + 按钮，点一次 → 数量变 2
const plus=p.locator('button').filter({hasText:/^\+$/}).first();
const plusCnt=await p.locator('button').filter({hasText:/^\+$/}).count();
console.log('+ 按钮数:', plusCnt);
if(plusCnt>0){ await plus.click({force:true}); await p.waitForTimeout(2500); }

const res=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const nums=[...t.matchAll(/¥\s*([\d,]+\.?\d{0,2})/g)].map(m=>parseFloat(String(m[1]).replace(/,/g,'')));
  const uniq=[...new Set(nums)];
  const sub=(t.match(/小计\s*¥\s*([\d.]+)/)||[])[1];
  const pay=(t.match(/实付[^\d]*¥\s*([\d.]+)/)||[])[1];
  return {小计:sub||null, 实付:pay||null, 金额集合:uniq.slice(0,14), 有数量2:/×\s*2|数量\s*2|x2/.test(t)};
});
console.log('改数量为 2 后:', JSON.stringify(res));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/amount-check3.png'});
await b.close();
