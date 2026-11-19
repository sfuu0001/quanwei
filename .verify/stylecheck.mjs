import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
await p.goto('http://127.0.0.1:4174/',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(3000);
const r=await p.evaluate(()=>{
  const sheets=[...document.styleSheets].map(s=>({href:(s.href||'inline').split('/').pop(), rules:(()=>{try{return s.cssRules.length}catch(e){return -1}})()}));
  const hdr=[...document.querySelectorAll('#root *')].find(e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return s.position==='sticky'&&b.height>30&&b.height<140&&b.y<=2;});
  const body=getComputedStyle(document.body);
  return {
    sheets,
    bodyBg: body.backgroundColor,
    bodyFont: body.fontFamily.slice(0,40),
    hdrH: hdr?Math.round(hdr.getBoundingClientRect().height):null,
    hdrBg: hdr?getComputedStyle(hdr).backgroundColor:null,
    hdrBlur: hdr?getComputedStyle(hdr).backdropFilter:null,
    tailwindApplied: !!document.querySelector('#root .bg-white, #root [class*="flex"]'),
  };
});
console.log('样式表:', JSON.stringify(r.sheets));
console.log('body 背景:', r.bodyBg, '| 字体:', r.bodyFont);
console.log('顶栏:', r.hdrH+'px', r.hdrBg, '| backdrop:', r.hdrBlur);
console.log('Tailwind 生效:', r.tailwindApplied);
await p.screenshot({path:'.verify/after-load.png'});
await b.close();
