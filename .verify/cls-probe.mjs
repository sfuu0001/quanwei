import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--host-resolver-rules=MAP urbradar.com 8.218.78.55','--no-sandbox']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
await p.addInitScript(()=>{
  window.__shifts=[];
  new PerformanceObserver(l=>{
    for(const e of l.getEntries()){
      if(e.hadRecentInput) continue;
      const srcs=(e.sources||[]).map(s=>s.node?(s.node.tagName||'')+'.'+String(s.node.className||'').slice(0,40):'?');
      window.__shifts.push({v:+e.value.toFixed(4),t:Math.round(e.startTime),srcs});
    }
  }).observe({type:'layout-shift',buffered:true});
});
await p.goto('https://urbradar.com/',{waitUntil:'load',timeout:120000}).catch(()=>{});
await p.waitForTimeout(6000);
const r=await p.evaluate(()=>({shifts:window.__shifts.filter(s=>s.v>0.001), total:window.__shifts.reduce((a,s)=>a+s.v,0)}));
console.log('CLS 合计:', r.total.toFixed(4));
console.log('显著位移（>0.001）:');
r.shifts.forEach(s=>console.log('  +'+s.v+' @'+s.t+'ms  来源:', s.srcs.join(' | ').slice(0,160)));
await b.close();
