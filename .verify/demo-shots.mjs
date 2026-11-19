import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
const t0=Date.now();
await p.goto('http://127.0.0.1:4176/',{waitUntil:'commit',timeout:120000});
for(const [ms,name] of [[800,'demo-0.8s'],[3000,'demo-3s'],[8000,'demo-8s']]){
  const wait=ms-(Date.now()-t0); if(wait>0) await p.waitForTimeout(wait);
  const st=await p.evaluate(()=>({sk:!!document.getElementById('ur-boot-skeleton'),kids:document.querySelectorAll('#root *').length})).catch(()=>({}));
  await p.screenshot({path:`.verify/${name}.png`}).catch(()=>{});
  console.log(`${name}: 骨架在屏=${st.sk} root节点=${st.kids}`);
}
let done=null;
try{ await p.waitForFunction(()=>document.querySelectorAll('#root nav, #root header, #root button, #root img').length>3,{timeout:180000,polling:300}); done=Date.now()-t0; }catch{}
console.log('真实内容出现:', done, 'ms');
await p.screenshot({path:'.verify/demo-loaded.png'}).catch(()=>{});
await b.close();
