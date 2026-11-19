import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9335',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
const r=await p.evaluate(()=>({ready:document.readyState, hasBody:!!document.body, url:location.href.slice(0,70)})).catch(e=>({err:String(e).slice(0,80)}));
console.log('B 状态:', JSON.stringify(r));
await p.screenshot({path:'.verify/window-B.png', timeout:15000}).catch(e=>console.log('截图失败:', String(e).slice(0,60)));
await b.close().catch(()=>{});
