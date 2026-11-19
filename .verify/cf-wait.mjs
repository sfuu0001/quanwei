import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
for (let i=0;i<8;i++){
  await p.waitForTimeout(3000);
  const t = (await p.evaluate(() => {
    const m = document.querySelector('main') || document.body;
    return (m.innerText||'').replace(/\s+/g,' ').trim();
  })) || '';
  if (t.length > 80) { console.log('内容就绪（第 '+(i+1)+' 轮）'); break; }
}
await p.screenshot({ path: process.argv[2] || '.verify/cf-step2.png' });
console.log('URL:', p.url());
console.log('--- main 文本 ---');
console.log(((await p.evaluate(() => { const m=document.querySelector('main')||document.body; return m.innerText||''; })) || '').replace(/\n{2,}/g,'\n').slice(0, 900));
