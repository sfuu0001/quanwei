import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BPS=47*1024;
async function run(url,label,shot){
  const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
  const ctx=await b.newContext({viewport:{width:430,height:932}});
  const p=await ctx.newPage();
  const cdp=await ctx.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:BPS,uploadThroughput:BPS});
  const t0=Date.now();
  await p.goto(url,{waitUntil:'commit',timeout:240000}).catch(()=>{});
  await p.waitForTimeout(2000);
  await p.screenshot({path:shot}).catch(()=>{});
  const early=await p.evaluate(()=>{
    const f=(n)=>{const e=performance.getEntriesByType('paint').find(x=>x.name===n);return e?Math.round(e.startTime):null};
    return {fcp:f('first-contentful-paint'),fp:f('first-paint'),sk:!!document.getElementById('ur-boot-skeleton')};
  }).catch(()=>({}));
  let real=null;
  try{
    await p.waitForFunction(()=>document.querySelectorAll('#root nav, #root header, #root button, #root img').length>3,{timeout:240000,polling:250});
    real=Date.now()-t0;
  }catch{real=null;}
  await b.close();
  return {label,early,real};
}
const a=await run('http://127.0.0.1:4174/','有骨架+异步CSS','.verify/real-2s-with.png');
const b2=await run('http://127.0.0.1:4175/','改前基线','.verify/real-2s-before.png');
console.log('\n=== 47KB/s · RTT40ms 实测对照 ===');
for(const r of [a,b2]) console.log(r.label.padEnd(18)+'FCP='+String(r.early.fcp).padStart(6)+'ms  骨架在屏='+String(r.early.sk).padStart(5)+'  真实内容='+String(r.real).padStart(6)+'ms');
