import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
async function snap(port,label){
  try{
    const b=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:20000});
    const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
    const r=await p.evaluate(()=>({
      url: location.href.slice(0,70),
      ready: document.readyState,
      文本: (document.body.innerText||'').length,
      在商家端: /沽清|订单中心/.test(document.body.innerText||''),
      菜品数: JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').length,
      价格样本: JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').slice(0,3).map(d=>d.name+':'+d.price),
    }));
    console.log('【'+label+'】', JSON.stringify(r,null,1).slice(0,420));
    await b.close().catch(()=>{});
  }catch(e){ console.log('【'+label+'】连接失败', String(e).slice(0,80)); }
}
await snap(9334,'A 顾客');
await snap(9335,'B 商家');
