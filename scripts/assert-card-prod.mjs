import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const M={isLoggedIn:true,phone:'13800000000',staffId:'staff-01',staffNo:'M001',name:'验收店长',role:'manager',roleTitle:'店长',permissions:['contingency:view','pos:checkout','menu:status_toggle','menu:price_edit'],hardwareHash:'t',deviceFingerprint:'t',loginAt:new Date().toISOString()};
const ORDER={id:'ord-din-7078',orderNo:'UR-DIN-7078',truckId:'truck-01',truckName:'黑曜石 01 号流动餐车',userId:'tcb_u_70782026',userPhone:'139-7078-8821',customerName:'先锋食客 · 7078号',channelType:'dine_in',channel:'dine_in',tableCode:'A2',tableId:'tbl-2',tableZone:'餐车外摆区',items:[{name:'果木烟熏黑豚炙烤五花',quantity:1,price:55,options:'孜然椒盐味, 焦香金黄'},{name:'黑松露墨汁手工玉棋',quantity:2,price:88,options:'浓郁黑松露酱, 现磨巴马干酪'},{name:'火山岩黑熔岩蛋糕',quantity:1,price:36,options:'流心爆浆'}],totalAmount:248,merchantNetPayout:248,status:'cooking',statusText:'后厨现制中 (阶段 1/4)',createdTime:'12:36:20',etaMinutes:10,progressPercent:45};
const b=await chromium.launch({executablePath:EXE,headless:true});
const results={};
for (const [name,w] of [['narrow',1500],['wide',1920]]){
  const ctx=await b.newContext({viewport:{width:w,height:1200}});
  const p=await ctx.newPage();
  const errs=[]; p.on('console',m=>{const t=m.text(); if(t.includes('ErrorBoundary')||t.includes('Minified React error')) errs.push(t.slice(0,120));});
  await p.goto('http://8.218.78.55/?role=merchant',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(16000);
  await p.evaluate(({s,o})=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));localStorage.setItem('obsidian_truck_orders',JSON.stringify([o]));localStorage.setItem('obsidian_merchant_active_tab',JSON.stringify('contingency'));},{s:M,o:ORDER});
  await p.reload({waitUntil:'domcontentloaded'});
  await p.waitForTimeout(14000);
  if(!(await p.evaluate(()=>document.body.innerText.includes('菜品清单')))){await p.evaluate(()=>document.querySelector('[data-purpose="order-card"] div')?.click());await p.waitForTimeout(1000);}
  results[name]=await p.evaluate(()=>{
    const card=document.querySelector('[data-purpose="order-card"]');
    if(!card) return {found:false};
    const cs=getComputedStyle(card);
    const btns=[...card.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();const s=getComputedStyle(b);return {t:b.innerText.trim().slice(0,10),h:Math.round(r.height),radius:s.borderRadius,shadow:s.boxShadow};});
    const toolRow=card.querySelector('.flex.flex-wrap');
    const txt=card.innerText;
    return {
      found:true,
      cardBorder:cs.borderColor, cardRadius:cs.borderRadius,
      emoji:/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(txt),
      progress:(txt.match(/上桌进度 \d\/3/)||[''])[0],
      overflowX: toolRow ? toolRow.scrollWidth - toolRow.clientWidth : -1,
      heights:[...new Set(btns.map(b=>b.h))],
      shadows:[...new Set(btns.map(b=>b.shadow))].slice(0,2),
      btnTexts:btns.map(b=>b.t)
    };
  });
  results[name].consoleErrors=errs;
  await ctx.close();
}
console.log(JSON.stringify(results,null,1));
await b.close();
