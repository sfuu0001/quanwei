import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
for(const [url,label] of [
  ['https://urbradar.com/?role=merchant','商家端默认'],
  ['https://urbradar.com/?role=merchant&merchantTab=inventory','库存(用 mockEnhancedData)'],
  ['https://urbradar.com/?role=merchant&merchantTab=menu','菜单(菜品参数规则)'],
]){
  const ctx=await b.newContext({viewport:{width:1440,height:900}});
  const p=await ctx.newPage();
  const errs=[];
  p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
  await p.goto(url,{waitUntil:'load',timeout:90000}).catch(e=>errs.push('goto:'+e.message.slice(0,60)));
  await p.waitForTimeout(4000);
  const r=await p.evaluate(()=>({kids:document.querySelectorAll('#root *').length, body:(document.body.innerText||'').length})).catch(()=>({}));
  console.log(label.padEnd(24)+' 节点:'+String(r.kids).padStart(5)+' 文本:'+String(r.body).padStart(5)+' 报错:'+errs.length);
  errs.slice(0,2).forEach(e=>console.log('    '+e));
  await ctx.close();
}
await b.close();
