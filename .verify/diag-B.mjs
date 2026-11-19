import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9335',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('urbradar.com'));
const r=await p.evaluate(()=>{
  const res=performance.getEntriesByType('resource');
  const js=res.filter(x=>/\.js(\?|$)/.test(x.name));
  const failed=js.filter(x=>x.transferSize===0 && x.decodedBodySize===0);
  return {
    资源总数: res.length,
    JS数: js.length,
    JS零字节: failed.length,
    零字节样例: failed.slice(0,3).map(x=>x.name.split('/').pop()),
    最慢: js.sort((a,b)=>b.duration-a.duration).slice(0,3).map(x=>({f:x.name.split('/').pop(),ms:Math.round(x.duration)})),
    root子节点: document.getElementById('root')?document.getElementById('root').children.length:null,
  };
}).catch(e=>({err:String(e).slice(0,100)}));
console.log(JSON.stringify(r,null,1).slice(0,700));
await b.close().catch(()=>{});
