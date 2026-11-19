import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9335',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
const r=await p.evaluate(()=>({
  文本:(document.body.innerText||'').length,
  有沽清:/沽清/.test(document.body.innerText||''),
  有管理品类:/管理品类/.test(document.body.innerText||''),
  已登录商家: !!localStorage.getItem('obsidian_merchant_auth'),
  菜品数: JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').length,
  url: location.href.slice(0,70),
})).catch(e=>({err:String(e).slice(0,80)}));
console.log('B 商家窗口:', JSON.stringify(r,null,1).slice(0,400));
await p.screenshot({path:'.verify/window-B2.png', timeout:15000}).catch(()=>{});
await b.close().catch(()=>{});
