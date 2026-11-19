import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
for (let i=0;i<14;i++){
  await p.waitForTimeout(3000);
  const ready = await p.evaluate(()=>/Proxied|DNS only|urbradar\.com\s+A/i.test(document.body.innerText||''));
  if (ready) { console.log('第 '+(i+1)+' 轮已渲染'); break; }
}
await p.screenshot({ path: '.verify/cf-dns-final.png' });
const rows = await p.evaluate(()=>[...document.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('td')].map(td=>(td.innerText||'').replace(/\s+/g,' ').trim()).join(' | ')).filter(s=>s.length>4).slice(0,8));
rows.forEach(r=>console.log('  '+r.slice(0,130)));
// zone 状态横幅
const t = await p.evaluate(()=>document.body.innerText||'');
const i = t.search(/active|pending|nameserver/i);
console.log('--- 状态片段 ---');
console.log(t.slice(Math.max(0,i-100), i+300).replace(/\n{2,}/g,'\n'));
await b.close().catch(()=>{});
