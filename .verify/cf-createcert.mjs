import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
await p.locator('button', { hasText: /Create Certificate/ }).first().click({ timeout: 20000 });
console.log('已点 Create Certificate');
await p.waitForTimeout(4000);
await p.screenshot({ path: '.verify/cf-certmodal.png' });
const t=(await p.evaluate(()=>document.body.innerText)).replace(/\n{3,}/g,'\n\n');
const i=t.indexOf('Private key');
const j=t.indexOf('Hostnames');
console.log(t.slice(Math.max(0,Math.min(i>=0?i:9999, j>=0?j:9999)-800), 1200));
// 选择器名单（找有效期的下拉）
const sels = await p.evaluate(()=>[...document.querySelectorAll('select')].map(s=>({n:s.name||s.id, opts:[...s.options].map(o=>o.text).slice(0,8)})));
console.log('--- select ---', JSON.stringify(sels));
