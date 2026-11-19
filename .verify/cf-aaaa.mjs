import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<10;i++){ await p.waitForTimeout(2500); const ok=await p.evaluate(()=>/Edit/i.test(document.body.innerText||'')); if(ok) break; }
// 用搜索框搜 urbradar.com，看所有记录
const info=await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const hasAAAA=/AAAA/.test(t);
  // 抓所有可能的数据行
  const rows=[];
  document.querySelectorAll('[role="row"],tr').forEach(tr=>{
    const txt=(tr.innerText||'').replace(/\n/g,' ').replace(/\s+/g,' ').trim();
    if(txt.length>8) rows.push(txt.slice(0,120));
  });
  return {有AAAA字样:hasAAAA, 行数:rows.length, 行: [...new Set(rows)].slice(0,12)};
});
console.log('页面含 AAAA:', info.有AAAA字样);
info.行.forEach(r=>console.log('  '+r));
await b.close().catch(()=>{});
