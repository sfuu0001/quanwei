import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const S={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.connectOverCDP('http://127.0.0.1:9335',{timeout:15000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
await p.evaluate((s)=>{ localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)); }, S);
await p.goto('https://urbradar.com/index.html?role=merchant&merchantTab=menu',{waitUntil:'domcontentloaded',timeout:90000});
await p.waitForTimeout(9000);
const st=await p.evaluate(()=>({
  url: location.href,
  有沽清页: /沽清/.test(document.body.innerText||''),
  有管理品类: /管理品类/.test(document.body.innerText||''),
  登录: !!localStorage.getItem('obsidian_merchant_auth'),
  菜品数: JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').length,
}));
console.log('B 商家端:', JSON.stringify(st,null,1).slice(0,400));
await b.close().catch(()=>{});
