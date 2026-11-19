import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
// 1) 看 A 窗口当前第一道在售菜的价格
const b=await chromium.connectOverCDP('http://127.0.0.1:9334',{timeout:20000});
const pA=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
const before=await pA.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
  const on=d.find(x=>x.available!==false);
  return {id:on?.id, name:on?.name, price:on?.price};
});
console.log('A 窗口第一道在售菜:', JSON.stringify(before));
await b.close().catch(()=>{});
// 2) 从 Node 端直接向服务端发广播（等价商家端 effect 里的 publishDomainChange）
const wsUrl='ws://urbradar.com/ws';
const { default: WS } = await import('file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/ws/index.js').catch(()=>({default:null}));
console.log('ws 模块:', wsUrl);
