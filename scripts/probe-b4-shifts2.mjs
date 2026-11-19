import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const MANAGER={isLoggedIn:true,phone:'13800000000',staffId:'staff-01',staffNo:'M001',name:'验收店长',role:'manager',roleTitle:'店长',permissions:['contingency:view','pos:checkout','loss:record','menu:status_toggle','menu:price_edit','supply:order'],hardwareHash:'test',deviceFingerprint:'test',loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:EXE,headless:true});
const p=await (await b.newContext({viewport:{width:1600,height:1200}})).newPage();
await p.goto('http://127.0.0.1:4201/?role=merchant',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(7000);
await p.evaluate(s=>localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)),MANAGER);
await p.evaluate(()=>localStorage.setItem('obsidian_merchant_active_tab',JSON.stringify('shifts')));
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForTimeout(10000);
const info=await p.evaluate(()=>{
  const main=document.querySelector('main');
  const btns=[...document.querySelectorAll('button')].map(b=>b.innerText.replace(/\s+/g,' ').trim());
  return {
    mainLen: main?main.innerText.length:0,
    mainHead: main?main.innerText.slice(0,400):'',
    refundBtns: btns.filter(t=>t.includes('退款')||t.includes('交班')||t.includes('预订')).slice(0,20),
    jumpBtns: btns.filter(t=>t.includes('前往')).slice(0,10)
  };
});
console.log(JSON.stringify(info,null,1));
await b.close();
