import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(6000);

const tabs=[['点餐','首页'],['工单','订单'],['我的','个人'],['券包','优惠券']];
for(const [label,name] of tabs){
  const btn=p.locator('button,div').filter({hasText:new RegExp('^\s*'+label+'\s*$')}).last();
  if(await btn.count()){ await btn.click({force:true}); await p.waitForTimeout(3500); }
  const r=await p.evaluate(()=>({nodes:document.querySelectorAll('#root *').length, text:(document.body.innerText||'').length, blank:!/\S/.test(document.body.innerText||'')}));
  console.log(`${name}(${label}): 节点=${r.nodes} 文本=${r.text} 空白=${r.blank}`);
}
console.log('pageerror:', errs.length); errs.slice(0,3).forEach(e=>console.log('  '+e));
await b.close();
