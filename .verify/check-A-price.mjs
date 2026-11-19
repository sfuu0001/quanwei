import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9334',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
const r=await p.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  const t=d.find(x=>x.id==='dish-pos-4');
  return {storage价:t?.price, 页面含88:(document.body.innerText||'').includes('88')};
});
console.log('A 窗口现在:', JSON.stringify(r));
await p.screenshot({path:'.verify/A-after-price.png', timeout:15000}).catch(()=>{});
await b.close().catch(()=>{});
