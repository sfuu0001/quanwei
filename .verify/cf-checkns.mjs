import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com', { waitUntil: 'domcontentloaded', timeout: 60000 });
let t='';
for (let i=0;i<12;i++){ await p.waitForTimeout(3000); t=await p.evaluate(()=>document.body.innerText||''); if(/Check nameservers|Pending|Active/.test(t)) break; }
const btn = p.locator('button').filter({ hasText: /Check nameservers now/ }).first();
if (await btn.count()) {
  await btn.click({ force: true });
  console.log('已点「Check nameservers now」');
  await p.waitForTimeout(8000);
  const r = await p.evaluate(()=>document.body.innerText||'');
  const i = r.search(/nameserver|Pending|Active|queued/i);
  console.log(r.slice(Math.max(0,i-100), i+400).replace(/\n{2,}/g,'\n'));
} else {
  console.log('未找到检测按钮（可能已自动激活）');
  const i = t.search(/Pending|Active/);
  console.log(t.slice(Math.max(0,i-150), i+300).replace(/\n{2,}/g,'\n'));
}
await p.screenshot({ path: '.verify/cf-checkns.png' });
await b.close().catch(()=>{});
