import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const ctx = b.contexts()[0];
const p = ctx.pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
let body = null;
p.on('response', async r => {
  if (r.url().includes('/certificates') && r.status() >= 400) {
    try { body = { status: r.status(), url: r.url(), text: await r.text() }; } catch(e){ body = {err:String(e)}; }
  }
});
await p.locator('button').filter({ hasText: /^Create$/ }).last().click();
await p.waitForTimeout(8000);
console.log(JSON.stringify(body, null, 2)?.slice(0, 1200) || '（未捕获响应体）');
await b.close().catch(()=>{});
