import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
await p.goto('http://127.0.0.1:4174/',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(3500);
const r = await p.evaluate(()=>{
  const all=[...document.querySelectorAll('#root *')];
  // 找宽度接近 430 且居中的最深容器
  const cands=all.map(e=>{const b=e.getBoundingClientRect();const s=getComputedStyle(e);return {e,b,s};})
    .filter(x=>Math.abs(x.b.width-430)<3 && x.b.height>400)
    .map(x=>({cls:(x.e.className||'').toString().slice(0,140),w:Math.round(x.b.width),h:Math.round(x.b.height),x:Math.round(x.b.x),y:Math.round(x.b.y),radius:x.s.borderRadius,border:x.s.borderTopWidth+' '+x.s.borderTopColor,shadow:x.s.boxShadow.slice(0,70),bg:x.s.backgroundColor}));
  const bodyBg=getComputedStyle(document.body);
  return {cands, bodyBg: bodyBg.backgroundColor, bodyImg: bodyBg.backgroundImage.slice(0,60)};
});
console.log(JSON.stringify(r,null,1));
await b.close();
