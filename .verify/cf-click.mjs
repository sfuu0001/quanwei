import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
const text = process.argv[2];
// 优先找可点击容器（含该文本的最小可点祖先）
const clicked = await p.evaluate((t) => {
  const nodes = [...document.querySelectorAll('button, a, [role="button"], div, li')];
  const cands = nodes.filter(n => (n.innerText||'').includes(t));
  if (!cands.length) return false;
  cands.sort((a,b)=>(a.innerText||'').length-(b.innerText||'').length);
  const el = cands[0].closest('button, a, [role="button"]') || cands[0];
  el.click();
  return true;
}, text);
console.log('点击', JSON.stringify(text), '->', clicked);
await p.waitForTimeout(4000);
await p.screenshot({ path: process.argv[3] || '.verify/cf-afterclick.png' });
console.log('URL:', p.url());
console.log('--- 文本 ---');
console.log(((await p.evaluate(()=>document.body.innerText))||'').replace(/\n{2,}/g,'\n').slice(0, 600));
