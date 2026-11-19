import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,100)));
const t0=Date.now();
await p.goto('https://www.urbradar.com/',{waitUntil:'load',timeout:90000});
const loadMs=Date.now()-t0;
const perf=await p.evaluate(()=>{
  const n=performance.getEntriesByType('navigation')[0];
  const paint=performance.getEntriesByType('paint');
  const fcp=paint.find(x=>x.name==='first-contentful-paint');
  return {ttfb:n?Math.round(n.responseStart):null, domReady:n?Math.round(n.domContentLoadedEventEnd):null,
          load:n?Math.round(n.loadEventEnd):null, fcp:fcp?Math.round(fcp.startTime):null,
          rootNodes:document.querySelectorAll('#root *').length};
});
console.log('=== https://urbradar.com 首屏（直连）===');
console.log('  实际加载: '+loadMs+' ms');
console.log('  TTFB: '+perf.ttfb+' ms ｜ DOMReady: '+perf.domReady+' ms ｜ FCP: '+perf.fcp+' ms');
console.log('  渲染节点: '+perf.rootNodes);
console.log('  pageerror: '+errs.length);
await p.screenshot({path:'.verify/final-speed.png'});
await b.close();
