import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
// 关掉提示条
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>/Got it/.test(x.innerText||'')); if(b) b.click(); });
await p.waitForTimeout(2000);
await p.screenshot({ path: '.verify/cf-dns-rows2.png' });
// 抓表格行（含代理状态）
const rows = await p.evaluate(()=>{
  const out=[];
  document.querySelectorAll('[role="row"], tr').forEach(tr=>{
    const cells=[...tr.querySelectorAll('[role="cell"], td')].map(td=>(td.innerText||'').replace(/\s+/g,' ').trim());
    const line=cells.filter(Boolean).join(' | ');
    if(line.length>4 && /urbradar|www|A\b/.test(line)) out.push(line.slice(0,140));
  });
  return out;
});
console.log('=== DNS 记录（含代理状态）===');
[...new Set(rows)].slice(0,6).forEach(r=>console.log('  '+r));
await b.close().catch(()=>{});
