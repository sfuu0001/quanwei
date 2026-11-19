import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
async function check(port, label){
  try {
    const b=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:20000});
    const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com')) || b.contexts()[0].pages()[0];
    const r=await p.evaluate(()=>({
      url: location.href.slice(0,80),
      文本长度:(document.body.innerText||'').length,
      有沽清:/沽清/.test(document.body.innerText||''),
      有管理品类:/管理品类/.test(document.body.innerText||''),
      有加入购物车:/加入购物车|立即购买/.test(document.body.innerText||''),
      菜品数: JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').length,
      已登录商家: !!localStorage.getItem('obsidian_merchant_auth'),
    }));
    console.log('【'+label+'】', JSON.stringify(r));
    await b.close().catch(()=>{});
  } catch(e){ console.log('【'+label+'】连接失败:', String(e).slice(0,90)); }
}
await check(9334,'A 顾客窗口');
await check(9335,'B 商家窗口');
