import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
await p.addInitScript(()=>{ window.__probe='ok'; });
await p.goto('http://127.0.0.1:4174/',{waitUntil:'load',timeout:60000});
await p.waitForTimeout(2000);
const r=await p.evaluate(()=>({
  probe: window.__probe,
  paint: performance.getEntriesByType('paint').map(x=>({n:x.name,t:Math.round(x.startTime)})),
  sk: !!document.getElementById('ur-boot-skeleton'),
  rootKids: document.querySelectorAll('#root *').length,
  real: document.querySelectorAll('#root nav, #root header, #root button, #root img').length,
}));
console.log(JSON.stringify(r,null,1));
await b.close();
