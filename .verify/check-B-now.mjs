import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9335',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
const r=await p.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  const t=d.find(x=>x.id==='dish-1')||d[0];
  return {
    url: location.href.slice(0,60),
    ready: document.readyState,
    文本长度:(document.body.innerText||'').length,
    是顾客端:/加入购物车|立即购买|点餐/.test(document.body.innerText||''),
    菜品数:d.length,
    第一道:t?t.name+':'+t.price:null,
    页面含60_6:(document.body.innerText||'').includes('60.6'),
  };
}).catch(e=>({err:String(e).slice(0,90)}));
console.log('顾客窗口:', JSON.stringify(r,null,1).slice(0,420));
await p.screenshot({path:'.verify/B-now.png', timeout:15000}).catch(()=>{});
await b.close().catch(()=>{});
