import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const MANAGER={isLoggedIn:true,phone:'13800000000',staffId:'staff-01',staffNo:'M001',name:'验收店长',role:'manager',roleTitle:'店长',permissions:['contingency:view','pos:checkout','loss:record','menu:status_toggle','menu:price_edit','supply:order'],hardwareHash:'test',deviceFingerprint:'test',loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:EXE,headless:true});
const p=await (await b.newContext({viewport:{width:1600,height:950}})).newPage();
const errs=[];
p.on('console',m=>{const t=m.text(); if(t.includes('ErrorBoundary')||t.includes('Minified React error')) errs.push(t.slice(0,160));});
await p.goto('http://127.0.0.1:4201/?role=merchant',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(7000);
await p.evaluate(s=>localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s)),MANAGER);
await p.evaluate(()=>localStorage.setItem('obsidian_merchant_active_tab',JSON.stringify('radar-console')));
await p.reload({waitUntil:'domcontentloaded'});
await p.waitForTimeout(10000);
const info=await p.evaluate(()=>{
  const main=document.querySelector('main');
  return {
    activeTab: localStorage.getItem('obsidian_merchant_active_tab'),
    mainHead: main?main.innerText.replace(/\s+/g,' ').slice(0,220):'(no main)',
    mainLen: main?main.innerText.length:0,
    hasErrorBoundaryText: document.body.innerText.includes('页面渲染异常')||document.body.innerText.includes('Something went wrong')
  };
});
console.log(JSON.stringify({...info, consoleErrors:errs},null,1));
await b.close();
