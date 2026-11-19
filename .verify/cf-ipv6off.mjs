import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b=await chromium.connectOverCDP('http://127.0.0.1:9333',{timeout:20000});
const p=(b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
for(let i=0;i<8;i++){ await p.waitForTimeout(2000); const ok=await p.evaluate(()=>/IPv6 Compatibility/i.test(document.body.innerText||'')); if(ok) break; }
const before=await p.evaluate(()=>{ const s=document.querySelectorAll('[role="switch"]'); return s[0]?s[0].getAttribute('aria-checked'):null; });
console.log('关闭前 IPv6 开关:', before);
await p.locator('[role="switch"]').first().click({force:true}).catch(async()=>{
  await p.locator('[role="switch"]').first().dispatchEvent('click').catch(()=>{});
});
await p.waitForTimeout(4000);
const after=await p.evaluate(()=>{ const s=document.querySelectorAll('[role="switch"]'); return s[0]?s[0].getAttribute('aria-checked'):null; });
console.log('关闭后 IPv6 开关:', after);
await b.close().catch(()=>{});
