import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const SESSION={isLoggedIn:true,phone:'13800000000',staffId:'staff-test',staffNo:'ST-9001',name:'测试店长',role:'manager',roleTitle:'店长',permissions:['all'],hardwareHash:'h',deviceFingerprint:'CF',deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'t',cpuCores:8,audioDspHash:'a',canvasHash:'c'},loginAt:new Date().toISOString()};
const snap = () => ({
  soldOut: (document.body.innerText.match(/已沽清/g)||[]).length,
  avail: (document.body.innerText.match(/在售|可售/g)||[]).length,
  lsAvail: (()=>{const a=JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}');return {keys:Object.keys(a).length, falseN:Object.values(a).filter(v=>v===false).length};})(),
  lsChannel: (()=>{const c=JSON.parse(localStorage.getItem('obsidian_dish_channel_overrides')||'{}');const ks=Object.keys(c);let off=0;for(const k of ks){const s=c[k];if(!s.delivery&&!s.dineIn&&!s.pickup)off++;}return {keys:ks.length, allOff:off};})(),
  dishesUnavail: (()=>{const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');return {total:d.length, unavail:d.filter(x=>x.available===false).length};})(),
});
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:1500,height:950}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.addInitScript(s=>{localStorage.setItem('obsidian_merchant_auth',JSON.stringify(s));},SESSION);
await p.goto('http://127.0.0.1:4174/?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
console.log('点击前:', JSON.stringify(await p.evaluate(snap)));
await p.locator('[title="一键全沽清"]').first().click({force:true});
await p.waitForTimeout(3500);
const t=await p.evaluate(()=>document.body.innerText);
console.log('Toast:', (t.match(/已一键将[^\n]*/)||['(无)'])[0]);
console.log('点击后:', JSON.stringify(await p.evaluate(snap)));
await p.screenshot({path:'.verify/soldout-after2.png'});
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await b.close();
