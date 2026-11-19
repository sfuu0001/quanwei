import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(6000);

const readSub=()=>p.evaluate(()=>{const m=(document.body.innerText||'').match(/小计\s*¥\s*([\d.]+)/);return m?parseFloat(m[1]):null;});

// 锁定一张卡：取第一张 article 里价格最大的（和牛拼盘 198）
const card=p.locator('article').filter({hasText:/极炙和牛拼盘/}).first();
const cnt=await card.count();
console.log('目标卡存在:', cnt>0);
const priceText=await card.evaluate(el=>{const m=(el.innerText||'').match(/¥\s*([\d.]+)/);return m?parseFloat(m[1]):null;});
console.log('该菜价格:', priceText);

const plus=card.locator('button').last();
await plus.click({force:true}); await p.waitForTimeout(1500);
const s1=await readSub(); console.log('加购 1 份 → 小计:', s1);
await plus.click({force:true}); await p.waitForTimeout(2000);
const s2=await readSub(); console.log('再加 1 份（应数量=2）→ 小计:', s2);

const p1=priceText, expect2=p1*2, wrong4=p1*4;
console.log('---');
console.log('单价', p1, '| 2 份正确值 =', expect2, '| 4 倍错误值 =', wrong4);
const verdict = s2===expect2 ? 'PASS 修复生效' : (s2===wrong4 ? 'FAIL 仍翻倍' : '需人工判断(可能含包装/配送费)');
console.log('判定:', verdict, '(实际', s2, ')');
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/amount-verdict.png'});
await b.close();
