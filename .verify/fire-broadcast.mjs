import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import WS from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/ws/index.js';

// 取 A 窗口当前 dishes
const b=await chromium.connectOverCDP('http://127.0.0.1:9334',{timeout:20000});
const pA=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
const dishes=await pA.evaluate(()=>JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]'));
await b.close().catch(()=>{});

const target=dishes.find(d=>d.id==='dish-pos-4')||dishes.find(d=>d.available!==false);
const old=target.price;
target.price=88;
console.log(`准备广播：${target.name}  ¥${old} → ¥88  （共 ${dishes.length} 道菜）`);

const ws=new WS('ws://8.218.78.55/ws', { headers: { Host: 'urbradar.com' } });
ws.on('open',()=>{
  ws.send(JSON.stringify({subscribe:'@menu'}));
  setTimeout(()=>{
    ws.send(JSON.stringify({publishTopic:'@menu', rev:Date.now(), by:'live-test', payload:{dishes}}));
    console.log('✓ 广播已发出');
    setTimeout(()=>{ ws.close(); process.exit(0); }, 1200);
  }, 300);
});
ws.on('error',(e)=>{ console.log('WS 错误:', String(e).slice(0,100)); process.exit(1); });
setTimeout(()=>{ console.log('超时'); process.exit(1); }, 8000);
