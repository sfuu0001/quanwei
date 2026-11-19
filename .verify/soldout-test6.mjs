import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const SESSION={isLoggedIn:true,phone:'13800000000',staffId:'s',staffNo:'ST-9001',name:'测试店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:1500,height:950}})).newPage();
await p.addInitScript(s=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},SESSION);
await p.goto('http://127.0.0.1:4174/?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
await p.locator('[title="一键全沽清"]').first().click({force:true});
await p.waitForTimeout(2500);
await p.reload({waitUntil:'load'});
await p.waitForTimeout(9000);
const r = await p.evaluate(()=>{
  const txt=document.body.innerText;
  const rows=document.querySelectorAll('tbody tr').length;
  const opts=[...document.querySelectorAll('option')].map(o=>o.textContent.trim()).filter(t=>/沽清|在售/.test(t));
  const dash=(txt.match(/—|-{2,}|缺料预警/g)||[]).length;
  const pageInfo=(txt.match(/\d+\s*\/\s*\d+\s*条|\d+\s*ITEMS|共\s*\d+/gi)||[]).slice(0,3);
  return {rows, opts, dashCount:dash, pageInfo,
     bodyHas: {已沽清:(txt.match(/已沽清/g)||[]).length, 在售:(txt.match(/在售/g)||[]).length},
     sample: txt.split('\n').filter(l=>l.trim()).slice(0,14)};
});
console.log(JSON.stringify(r,null,1).slice(0,1400));
await p.screenshot({path:'.verify/after-reload.png'});
await b.close();
