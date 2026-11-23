import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:EXE,headless:true});
const c=await b.newContext({viewport:{width:1600,height:1000}});
const p=await c.newPage();
await p.route('http://8.218.78.55/**', async r=>{const q=r.request();try{const res=await fetch(q.url(),{method:q.method(),headers:q.headers(),body:['GET','HEAD'].includes(q.method())?undefined:q.postData()??undefined});await r.fulfill({status:res.status,headers:{'content-type':res.headers.get('content-type')||'application/json'},body:await res.text()});}catch{await r.abort();}});
await p.addInitScript(()=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify({isLoggedIn:true,phone:'13800001111',staffId:'s1',staffNo:'E01',name:'测manager',role:'manager',roleTitle:'manager',permissions:[],hardwareHash:'h',deviceFingerprint:'d',loginAt:new Date().toISOString(),authMethod:'phone_pwd',demoMode:true}));});
await p.goto('http://127.0.0.1:3000/merchant',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(7000);
await p.evaluate(()=>{const c=[...document.querySelectorAll('.specular-card')].find(x=>(x.textContent||'').includes('运营总控'));c&&c.click();});
await p.waitForTimeout(4500);
const btn=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='知道了');if(b){b.click();return true;}return false;});
await p.waitForTimeout(900);
const res=await p.evaluate(()=>({
  muted:(document.querySelector('.ops-deck-scope aside')?.innerText||'').includes('已消音'),
  ackedStore:sessionStorage.getItem('obsidian_ops_ack_v1'),
  band:(document.querySelector('.ops-deck-scope aside')?.innerText||'').replace(/\s+/g,' ').slice(0,100)
}));
console.log('点击知道了:',btn);
console.log('结果:',JSON.stringify(res,null,1));
await p.screenshot({path:'C:/Users/sfuu0/AppData/Local/Temp/ack.png', clip:{x:1250,y:110,width:350,height:420}});
await b.close();
