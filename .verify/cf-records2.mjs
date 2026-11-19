import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
await p.evaluate(()=>{ const sc=document.querySelector('main')||document.scrollingElement; sc.scrollTop=sc.scrollHeight; });
await p.waitForTimeout(2000);
await p.screenshot({ path: '.verify/cf-records-bottom.png' });
// 提取表格行
const rows = await p.evaluate(() => {
  const trs=[...document.querySelectorAll('tr')];
  return trs.map(tr=>[...tr.querySelectorAll('td,th')].map(td=>(td.innerText||'').replace(/\s+/g,' ').trim()).filter(Boolean).join(' | ')).filter(s=>s.length>3);
});
console.log('--- 表格行 ---');
rows.slice(0,12).forEach(r=>console.log('  '+r));
const btns = await p.evaluate(()=>[...document.querySelectorAll('button')].map(b=>(b.innerText||'').trim()).filter(t=>t && t.length<30));
console.log('--- 按钮 ---', JSON.stringify([...new Set(btns)]));
