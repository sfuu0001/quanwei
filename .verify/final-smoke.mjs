import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6','--host-resolver-rules=MAP urbradar.com 104.21.0.0']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));
await p.goto(process.argv[2]||'https://urbradar.com/',{waitUntil:'load',timeout:120000});
await p.waitForTimeout(5000);
const r=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  return {节点:document.querySelectorAll('#root *').length, 文本:t.length, 售罄字样:(t.match(/售罄|沽清/g)||[]).length};
});
console.log('页面:', JSON.stringify(r));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/final-cf-smoke.png'});
await b.close();
