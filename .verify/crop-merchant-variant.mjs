import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const svg = (c1,c2) => 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c1}"/><circle cx="150" cy="140" r="80" fill="${c2}"/></svg>`).toString('base64');
const A=svg('#2b2420','#c8a05a'), B=svg('#1f2421','#8fae7d'), C=svg('#241f2b','#a78bd0');
const DISH={id:'d1',name:'岩烧和牛芝士堡',category:'snacks',price:48,imageUrl:A,description:'x',available:true,stock:99,
  variants:[{id:'v1',name:'标准单人份',price:48,imageUrl:A,displayMode:'text'},{id:'v2',name:'豪华双拼',price:68,imageUrl:B,displayMode:'both'},{id:'v3',name:'巨无霸三拼',price:88,imageUrl:C,displayMode:'image'}]};
const SESSION={isLoggedIn:true,phone:'13800000000',staffId:'s1',staffNo:'M001',name:'店长',role:'manager',roleTitle:'店长',permissions:['menu:price_edit'],loginAt:Date.now()};
const browser=await chromium.launch({executablePath:EXE,headless:true});
const ctx=await browser.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:2});
await ctx.addInitScript(({s,d})=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));localStorage.setItem('obsidian_merchant_active_tab',JSON.stringify('menu'));localStorage.setItem('obsidian_truck_dishes',JSON.stringify([d]));},{s:SESSION,d:DISH});
const page=await ctx.newPage();
await page.goto('http://127.0.0.1:3000/?role=merchant',{waitUntil:'domcontentloaded'});
await sleep(7000);
await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/参数|编辑/.test((x.textContent||'').trim())&&x.getBoundingClientRect().height>16);b?.click();});
await sleep(3000);
await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/规格变体/.test((x.textContent||'').trim()));b?.click();});
await sleep(2000);
const box=await page.evaluate(()=>{const t=[...document.querySelectorAll('th')].find(e=>(e.textContent||'').trim()==='变体图');if(!t)return null;const tr=t.closest('tr');const tb=tr?.closest('table');const r=tb.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:Math.min(r.height,300)};});
if(box){await page.screenshot({path:'.verify/variant-merchant.png',clip:box});console.log('cropped '+JSON.stringify({w:Math.round(box.width),h:Math.round(box.height)}));}
await browser.close();
