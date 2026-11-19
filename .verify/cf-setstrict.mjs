import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
// 点击 Full (Strict) 选项
const r = await p.evaluate(() => {
  const labels = [...document.querySelectorAll('div,label,li')].filter(e => /Full \(Strict\)/.test(e.innerText||'') && (e.innerText||'').length < 300);
  labels.sort((a,b)=>(a.innerText||'').length-(b.innerText||'').length);
  const t = labels[0];
  if (!t) return null;
  const rect = t.getBoundingClientRect();
  return { x: rect.x + rect.width - 40, y: rect.y + rect.height/2 };
});
console.log('Full(Strict) 位置:', JSON.stringify(r));
if (r) await p.mouse.click(r.x, r.y);
await p.waitForTimeout(2000);
await p.screenshot({ path: '.verify/cf-strict-selected.png' });
// 检查当前选中
const state = await p.evaluate(() => {
  const t = document.body.innerText;
  const m = t.match(/Currently running:\s*(\w+)/);
  return m ? m[1] : 'unknown';
});
console.log('选择后（保存前）Current:', state);
// 点 Save
const saveBtn = p.locator('button').filter({ hasText: /^Save$/ }).first();
if (await saveBtn.count()) { await saveBtn.click(); console.log('已点 Save'); }
await p.waitForTimeout(6000);
await p.screenshot({ path: '.verify/cf-strict-saved.png' });
const t2 = await p.evaluate(()=>document.body.innerText||'');
const i = t2.indexOf('Encryption mode');
console.log('--- 保存后 ---');
console.log(t2.slice(Math.max(0,i-80), i+400).replace(/\n{2,}/g,'\n'));
await b.close().catch(()=>{});
